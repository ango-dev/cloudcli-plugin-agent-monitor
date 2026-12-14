import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hostSessionsByPid, stopThroughHost, stopsThroughHost } from '../ui/index.js';

const claudeTurn = { agent: 'claude', origin: 'cloudcli', sessionId: 'claude-session-1', pid: 4100, status: 'working', shells: [] };
const codexTurn = { agent: 'codex', origin: 'cloudcli', sessionId: 'codex-thread-1', pid: 4200, status: 'working', shells: [] };
const backgroundShell = { pid: 4101, taskId: 'b5xsbzu5k', command: 'npm run dev' };

/** A host API recording what it was asked; `answer` is what each call resolves to. */
function fakeHost(answer = { ok: true, status: 'stopped', sessionId: 'app-1' }) {
  const calls = [];
  return {
    calls,
    stopSession: async (...args) => {
      calls.push(['stopSession', ...args]);
      return typeof answer === 'function' ? answer() : answer;
    },
    stopBackgroundTask: async (...args) => {
      calls.push(['stopBackgroundTask', ...args]);
      return typeof answer === 'function' ? answer() : answer;
    },
  };
}

test('a CloudCLI turn is stopped with the host\'s stopSession, named by its agent session id and provider', async () => {
  const host = fakeHost();
  assert.deepEqual(await stopThroughHost(host, claudeTurn), { ok: true, status: 'stopped', sessionId: 'app-1' });
  assert.deepEqual(await stopThroughHost(host, codexTurn), { ok: true, status: 'stopped', sessionId: 'app-1' });
  assert.deepEqual(host.calls, [
    ['stopSession', 'claude-session-1', { provider: 'claude' }],
    ['stopSession', 'codex-thread-1', { provider: 'codex' }],
  ]);
});

test('a CloudCLI background task is stopped with the host\'s per-task stop', async () => {
  const host = fakeHost();
  const result = await stopThroughHost(host, claudeTurn, backgroundShell);
  assert.equal(result.ok, true);
  assert.deepEqual(host.calls, [['stopBackgroundTask', 'claude-session-1', 'b5xsbzu5k', { provider: 'claude' }]]);
});

test('work CloudCLI did not start, or cannot name, is left to the signal', async () => {
  const host = fakeHost();
  const cases = [
    { ...claudeTurn, origin: 'terminal' },
    { ...claudeTurn, origin: 'ide' },
    { ...claudeTurn, sessionId: null },
    // agy keeps its conversations to itself, so there is no session to name.
    { agent: 'antigravity', origin: 'cloudcli', sessionId: null, pid: 4300, shells: [] },
    // Commands an exited agent left behind have no turn left to stop.
    { ...codexTurn, orphan: true, pid: null },
  ];
  for (const proc of cases) {
    assert.equal(stopsThroughHost(host, proc), false);
    assert.equal(await stopThroughHost(host, proc), null);
  }
  // A shell without a task id (a tool call the turn is waiting on) is signalled too.
  assert.equal(await stopThroughHost(host, claudeTurn, { pid: 4102, taskId: null }), null);
  assert.deepEqual(host.calls, []);
});

test('hosts without the actions (older CloudCLI) fall back to the signal', async () => {
  for (const api of [{}, { stopSession: 'nope' }, null, undefined]) {
    assert.equal(stopsThroughHost(api, claudeTurn), false);
    assert.equal(await stopThroughHost(api, claudeTurn), null);
    assert.equal(await stopThroughHost(api, claudeTurn, backgroundShell), null);
  }
  // A host with the turn stop but not the task stop still signals tasks.
  const sessionOnly = { stopSession: async () => ({ ok: true, status: 'stopped' }) };
  assert.equal(stopsThroughHost(sessionOnly, claudeTurn), true);
  assert.equal(await stopThroughHost(sessionOnly, claudeTurn, backgroundShell), null);
});

test('when CloudCLI has nothing running there, the tab signals instead', async () => {
  for (const status of ['not_running', 'not_found']) {
    const host = fakeHost({ ok: false, status, sessionId: null, error: 'nothing to stop' });
    assert.equal(await stopThroughHost(host, claudeTurn), null, status);
    assert.equal(await stopThroughHost(host, claudeTurn, backgroundShell), null, status);
  }
  // A host that throws or answers nonsense is treated like one without the action.
  assert.equal(await stopThroughHost(fakeHost(() => { throw new Error('boom'); }), claudeTurn), null);
  assert.equal(await stopThroughHost(fakeHost(() => undefined), claudeTurn), null);
});

test('a refusal or failure from CloudCLI is reported, not overridden by a signal', async () => {
  for (const status of ['forbidden', 'failed', 'error']) {
    const answer = { ok: false, status, sessionId: 'app-1', error: `${status}!` };
    assert.deepEqual(await stopThroughHost(fakeHost(answer), claudeTurn, backgroundShell), answer);
  }
});

// agy keeps no session id the tab could read; CloudCLI names the session for its pid.
test('an agent CloudCLI lists by pid is stopped through CloudCLI, by its CloudCLI session', async () => {
  const host = fakeHost();
  const agyTurn = { agent: 'antigravity', origin: 'cloudcli', sessionId: null, pid: 4300, status: 'working', shells: [] };
  const running = [{ sessionId: 'app-agy', provider: 'antigravity', providerSessionId: 'agy-1', processIds: [4300] }];
  const sessions = hostSessionsByPid(running);
  assert.equal(stopsThroughHost(host, agyTurn, null, sessions), true);
  assert.deepEqual(await stopThroughHost(host, agyTurn, null, sessions), { ok: true, status: 'stopped', sessionId: 'app-1' });
  assert.deepEqual(host.calls, [['stopSession', 'app-agy', { provider: 'antigravity' }]]);
  // Its commands have no task to stop: they are signalled.
  assert.equal(await stopThroughHost(host, agyTurn, { pid: 4301, taskId: null }, sessions), null);
  // Without the listing (an older CloudCLI) it is signalled, as before.
  assert.equal(stopsThroughHost(host, agyTurn, null, hostSessionsByPid(undefined)), false);
});
