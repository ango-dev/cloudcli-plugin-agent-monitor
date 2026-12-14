import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { createCollector } from '../server/collect.js';
import { RolloutReader, rolloutThreadId, runningSessions, summarizeCodexCall, threadActivity } from '../server/codex.js';
import { matchCommand } from '../server/agents.js';

const NOW = Date.UTC(2026, 11, 14, 5, 0, 0);
const HOST = 1000;
const MAIN = '01a272ee-d25e-76f0-9439-067bb7742793';
const SUB = '01a272ee-d2b5-7843-af37-995366e553c4';
const CWD = '/work/shop';

const iso = (ms) => new Date(ms).toISOString();
const line = (type, payload, ms) => ({ timestamp: iso(ms), type, payload });
// Shapes recorded from a real `codex app-server` 0.177.4 rollout.
const meta = (id, ms, extra = {}) => line('session_meta', { session_id: MAIN, id, timestamp: iso(ms), cwd: CWD, originator: 'cloudcli', cli_version: '0.177.4', source: 'vscode', ...extra }, ms);
const started = (ms) => line('event_msg', { type: 'task_started', turn_id: 't1' }, ms);
const userItem = (text, ms) => line('event_msg', { type: 'item_completed', item: { type: 'UserMessage', id: 'u1', content: [{ type: 'text', text, text_elements: [] }] } }, ms);
const execCall = (callId, cmd, ms) => line('response_item', { type: 'function_call', name: 'exec_command', arguments: JSON.stringify({ cmd, yield_time_ms: 500 }), call_id: callId }, ms);
const output = (callId, text, ms) => line('response_item', { type: 'function_call_output', call_id: callId, output: text }, ms);
const sessions = (state, ms, full = false) => line('world_state', { full, state: { command_sessions: { sessions: state, omitted: 0 } } }, ms);

function writeRollout(dir, id, entries) {
  const file = path.join(dir, 'sessions', '2026', '12', '14', `rollout-2026-12-14T05-03-03-${id}.jsonl`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, entries.map((entry) => `${JSON.stringify(entry)}\n`).join(''));
  return file;
}

test('rolloutThreadId reads the thread id from a rollout path only', () => {
  assert.equal(rolloutThreadId(`/h/.codex/sessions/2026/12/14/rollout-2026-12-14T05-03-03-${MAIN}.jsonl`), MAIN);
  assert.equal(rolloutThreadId('/h/.codex/thread-writer-locks/x.lock'), null);
  assert.equal(rolloutThreadId('/h/.codex/state_5.sqlite'), null);
});

test('summarizeCodexCall names commands, agents and free-form tools', () => {
  assert.deepEqual(summarizeCodexCall({ type: 'function_call', name: 'exec_command', arguments: '{"cmd":"npm test"}' }), { name: 'exec_command', detail: 'npm test', command: 'npm test' });
  assert.deepEqual(summarizeCodexCall({ type: 'function_call', name: 'shell', arguments: '{"command":["bash","-lc","make all"]}' }), { name: 'shell', detail: 'make all', command: 'make all' });
  assert.equal(summarizeCodexCall({ type: 'function_call', name: 'spawn_agent', namespace: 'multi_agent_v1', arguments: '{"message":"Check the API"}' }).detail, 'Check the API');
  assert.equal(summarizeCodexCall({ type: 'custom_tool_call', name: 'apply_patch', input: '\n*** Begin Patch\n*** Update File: a.js' }).detail, '*** Begin Patch');
  assert.equal(summarizeCodexCall({ type: 'function_call', name: 'write_stdin', arguments: '{"session_id":92268}' }).detail, 'session 92268');
});

test('RolloutReader follows a thread as lines are appended', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-monitor-codex-'));
  const file = writeRollout(dir, MAIN, [
    meta(MAIN, NOW - 60_000),
    started(NOW - 59_000),
    line('response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>...' }] }, NOW - 59_000),
    userItem('Run the migrations and keep the dev server up', NOW - 59_000),
    line('turn_context', { model: 'gpt-6.2-sol', cwd: CWD }, NOW - 59_000),
    execCall('c1', 'npm run dev', NOW - 50_000),
  ]);
  const reader = new RolloutReader(file);
  let state = reader.update();
  assert.equal(state.meta.id, MAIN);
  assert.equal(state.meta.originator, 'cloudcli');
  assert.equal(state.model, 'gpt-6.2-sol');
  assert.equal(state.firstPrompt, 'Run the migrations and keep the dev server up');
  assert.equal(state.turn.state, 'active');
  assert.deepEqual(threadActivity(state), { kind: 'tool', tools: [{ name: 'exec_command', detail: 'npm run dev', command: 'npm run dev' }] });

  // The command yields and keeps running in the background; half a line is still being written.
  const more = [
    output('c1', 'Chunk ID: 01ea16\nWall time: 0.5 seconds\nProcess running with session ID 92268\nOutput:\n', NOW - 49_000),
    sessions({ 92268: { session_id: 92268, status: 'Running', in_use: false } }, NOW - 49_000),
  ].map((entry) => `${JSON.stringify(entry)}\n`).join('');
  const done = JSON.stringify(line('event_msg', { type: 'task_complete', turn_id: 't1' }, NOW - 1_000));
  fs.appendFileSync(file, more + done.slice(0, 20));
  state = reader.update();
  assert.deepEqual(threadActivity(state), { kind: 'thinking' });
  assert.deepEqual(runningSessions(state), [{ id: '92268', command: 'npm run dev' }]);

  fs.appendFileSync(file, `${done.slice(20)}\n`);
  state = reader.update();
  assert.equal(state.turn.state, 'done');
  assert.equal(state.turn.outcome, 'completed');
  assert.equal(threadActivity(state), null);

  fs.appendFileSync(file, `${JSON.stringify(sessions({ 92268: { session_id: 92268, status: 'Exited' } }, NOW))}\n`);
  assert.deepEqual(runningSessions(reader.update()), []);

  // Replaced by a shorter file: read from the start again.
  writeRollout(dir, MAIN, [meta(MAIN, NOW), line('event_msg', { type: 'turn_aborted', reason: 'interrupted' }, NOW)]);
  state = reader.update();
  assert.equal(state.turn.outcome, 'interrupted');
  assert.equal(state.firstPrompt, null);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('matchCommand pairs a process with the command it runs', () => {
  const candidates = [{ command: 'sleep 700 # subagent build' }, { command: 'npm run dev' }];
  assert.equal(matchCommand(candidates, 'npm run dev'), candidates[1]);
  // bash runs a single command in place of itself, without the comment.
  assert.equal(matchCommand(candidates, 'sleep 700'), candidates[0]);
  assert.equal(matchCommand(candidates, 'python3 other.py'), null);
  assert.equal(matchCommand(candidates, ''), null);
});

const proc = (pid, ppid, args, extra = {}) => ({ pid, ppid, pgid: pid, startedAt: NOW - 30_000, cpu: 0, rssKb: 1000, comm: '', args, ...extra });
const CODEX_BIN = '/app/node_modules/@openai/codex-linux-x64/vendor/x86_64-unknown-linux-musl/bin/codex';

function codexFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-monitor-codex-'));
  const mainFile = writeRollout(dir, MAIN, [
    meta(MAIN, NOW - 30_000),
    started(NOW - 29_000),
    userItem('Fix the flaky checkout test', NOW - 29_000),
    line('response_item', { type: 'function_call', name: 'spawn_agent', namespace: 'multi_agent_v1', arguments: '{"message":"Run the build"}', call_id: 'spawn_1' }, NOW - 28_000),
    output('spawn_1', `{"agent_id":"${SUB}","nickname":"Newton"}`, NOW - 28_000),
    execCall('main_1', 'npm run dev -- --port 5173', NOW - 20_000),
    output('main_1', 'Process running with session ID 4242\n', NOW - 19_000),
    execCall('main_2', 'npm test', NOW - 2_000),
  ]);
  const subFile = writeRollout(dir, SUB, [
    meta(SUB, NOW - 28_000, { parent_thread_id: MAIN, agent_nickname: 'Newton', thread_source: 'subagent', source: { subagent: { thread_spawn: { parent_thread_id: MAIN, depth: 1, agent_nickname: 'Newton', agent_role: null } } } }),
    started(NOW - 28_000),
    userItem('Run the build', NOW - 28_000),
    execCall('sub_1', 'sleep 700 # build', NOW - 27_000),
  ]);
  const processes = [
    proc(HOST, 1, 'node dist-server/server/index.js', { startedAt: NOW - 86_400_000 }),
    proc(5000, HOST, `${CODEX_BIN} app-server`, { pgid: HOST, comm: 'codex' }),
    // Commands: each in a session of its own.
    proc(5001, 5000, '/bin/bash -c npm run dev -- --port 5173'),
    proc(5002, 5001, 'node vite.js'),
    proc(5003, 5000, 'npm test'),
    proc(5004, 5000, 'sleep 700'),
    proc(5010, 5004, 'sleep 700 --child'),
    // An MCP server Codex started: its own group, Codex's session.
    proc(5005, 5000, 'cloudcli browser-use-mcp'),
    // Short-lived helper with no thread yet.
    proc(5100, HOST, `${CODEX_BIN} app-server`, { pgid: HOST, startedAt: NOW - 1_000 }),
    // Not agents.
    proc(5200, HOST, `${CODEX_BIN} --version`),
    proc(5201, HOST, `${CODEX_BIN} app-server generate-ts --out x`),
  ];
  return { dir, mainFile, subFile, processes };
}

function codexCollector(fixture, overrides = {}) {
  return createCollector({
    configDir: path.join(fixture.dir, 'claude'),
    hostPid: HOST,
    platform: 'linux',
    home: '/h',
    listProcesses: async () => fixture.processes,
    readStdoutTargets: async () => new Map(),
    readCwd: async (pid) => (pid === 6000 ? '/work/agy-project' : '/srv/cloudcli'),
    readOpenFiles: async (pids) => new Map(pids.map((pid) => [pid, pid === 5000 ? ['/h/.codex/state_5.sqlite', fixture.mainFile, `/h/.codex/thread-writer-locks/${MAIN}.lock`, fixture.subFile] : []])),
    readSessionId: (pid) => (pid === 5005 ? HOST : pid === 5002 ? 5001 : pid),
    ...overrides,
  });
}

test('snapshot shows a Codex app-server with its thread, sub-agent and commands', async () => {
  const fixture = codexFixture();
  const snapshot = await codexCollector(fixture).snapshot({ now: NOW });
  const codex = snapshot.processes.filter((entry) => entry.agent === 'codex');
  assert.equal(codex.length, 1, 'helpers, version probes and schema generation are left out');
  const [entry] = codex;
  assert.equal(entry.pid, 5000);
  assert.equal(entry.mode, 'app-server');
  assert.equal(entry.origin, 'cloudcli');
  assert.equal(entry.sessionId, MAIN);
  assert.equal(entry.cwd, CWD);
  assert.equal(entry.version, '0.177.4');
  assert.equal(entry.lastPrompt, 'Fix the flaky checkout test');
  assert.equal(entry.status, 'working');
  assert.deepEqual(entry.turn.activity, { kind: 'tool', tools: [{ name: 'exec_command', detail: 'npm test' }] });

  assert.equal(entry.agents.length, 1);
  assert.equal(entry.agents[0].id, SUB);
  assert.equal(entry.agents[0].nickname, 'Newton');
  assert.equal(entry.agents[0].description, 'Run the build');
  assert.equal(entry.agents[0].parentId, null);
  assert.equal(entry.agents[0].state, 'running');

  const shells = Object.fromEntries(entry.shells.map((shell) => [shell.pid, shell]));
  assert.deepEqual(Object.keys(shells).map(Number).sort(), [5001, 5003, 5004], 'the MCP server and the command\'s own child are not listed');
  assert.equal(shells[5001].background, true);
  assert.equal(shells[5001].execSession, '4242');
  assert.equal(shells[5001].command, 'npm run dev -- --port 5173');
  assert.equal(shells[5003].background, false);
  assert.equal(shells[5003].agentId, null);
  assert.equal(shells[5004].background, false);
  assert.equal(shells[5004].agentId, SUB);
  assert.equal(shells[5004].command, 'sleep 700 # build');
  assert.deepEqual(snapshot.summary.byAgent, { claude: 0, codex: 1, antigravity: 0 });
  assert.equal(snapshot.summary.runningAgents, 1);
  fs.rmSync(fixture.dir, { recursive: true, force: true });
});

test('snapshot shows Antigravity turns with the commands they run', async () => {
  const fixture = codexFixture();
  fixture.processes = [
    proc(HOST, 1, 'node dist-server/server/index.js'),
    proc(6000, HOST, '/h/.local/bin/agy acp --dangerously-skip-permissions'),
    proc(6001, 6000, '/h/.local/bin/language_server --stdio', { pgid: 6000 }),
    proc(6002, 6001, '/bin/bash -c npm run build', { pgid: 6000 }),
    proc(6003, 6002, 'node build.js', { pgid: 6000 }),
    // A command bash ran in place of itself.
    proc(6004, 6000, 'sleep 900', { pgid: 6000 }),
    proc(6100, HOST, '/h/.local/bin/agy models'),
  ];
  const snapshot = await codexCollector(fixture, { readSessionId: () => 6000 }).snapshot({ now: NOW });
  const agy = snapshot.processes.filter((entry) => entry.agent === 'antigravity');
  assert.equal(agy.length, 1);
  assert.equal(agy[0].pid, 6000);
  assert.equal(agy[0].mode, 'acp');
  assert.equal(agy[0].bypass, true);
  assert.equal(agy[0].origin, 'cloudcli');
  assert.equal(agy[0].status, 'working');
  assert.equal(agy[0].cwd, '/work/agy-project');
  assert.deepEqual(agy[0].shells.map((shell) => [shell.pid, shell.command, shell.kind]), [
    [6001, '/h/.local/bin/language_server --stdio', 'process'],
    [6004, 'sleep 900', 'process'],
  ]);
  fs.rmSync(fixture.dir, { recursive: true, force: true });
});

test('commands an exited agent left running stay visible and stoppable', async () => {
  const fixture = codexFixture();
  const collector = codexCollector(fixture);
  await collector.snapshot({ now: NOW });
  // Codex is gone; its background command lives on under init, and the sub-agent's command lost its
  // shell but not what the shell ran. A new process reuses one pid.
  fixture.processes = [
    proc(HOST, 1, 'node dist-server/server/index.js'),
    proc(5001, 1, '/bin/bash -c npm run dev -- --port 5173'),
    proc(5002, 5001, 'node vite.js'),
    proc(5003, 1, 'npm test', { startedAt: NOW - 1_000 }),
    proc(5010, 1, 'sleep 700 --child'),
  ];
  const snapshot = await collector.snapshot({ now: NOW + 4_000 });
  const orphans = snapshot.processes.filter((entry) => entry.orphan);
  assert.equal(orphans.length, 1);
  assert.equal(orphans[0].agent, 'codex');
  assert.equal(orphans[0].pid, null);
  assert.equal(orphans[0].ownerPid, 5000);
  assert.equal(orphans[0].sessionId, MAIN);
  assert.deepEqual(orphans[0].shells.map((shell) => [shell.pid, shell.command]), [[5001, 'npm run dev -- --port 5173'], [5010, 'sleep 700 --child']]);
  assert.equal(snapshot.summary.processes, 0);
  assert.equal(snapshot.summary.shells, 2);
  const byPid = new Map(fixture.processes.map((entry) => [entry.pid, entry]));
  assert.equal(collector.isLeftBehind(byPid.get(5001), byPid), true);
  assert.equal(collector.isLeftBehind(byPid.get(5003), byPid), false, 'a reused pid is not the command that was left');
  fs.rmSync(fixture.dir, { recursive: true, force: true });
});
