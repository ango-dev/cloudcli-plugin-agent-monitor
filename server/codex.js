// Codex rollout readers: what a Codex thread is doing, from the JSONL rollout it writes.
//
// Codex (0.177) writes every thread to `$CODEX_HOME/sessions/YYYY/MM/DD/rollout-<time>-<threadId>.jsonl`
// and keeps that file open while the thread is loaded, so the files a Codex process has open name its
// threads. The first line (`session_meta`) has the thread id, working directory, the client that started
// it (`originator`, "cloudcli" for CloudCLI) and, for a sub-agent, its parent thread and nickname.
// `event_msg` lines mark turns (`task_started`, `task_complete`, `turn_aborted`); `response_item` lines
// hold tool calls and their outputs, matched by `call_id`; `world_state` lines list the command
// sessions still running in the background (`command_sessions`).

import fs from 'node:fs';
import { StringDecoder } from 'node:string_decoder';

import { parseTime } from './transcripts.js';

const ROLLOUT_FILE = /[\\/]rollout-[^\\/]*?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/i;
// Read at most this much of a rollout the first time; older lines matter little for what runs now.
const FIRST_READ_BYTES = 8 * 1024 * 1024;
const MAX_PENDING = 50;

/** The thread id in a rollout file name, or null when the path is not a rollout. */
export function rolloutThreadId(file) {
  const match = ROLLOUT_FILE.exec(String(file || ''));
  return match ? match[1].toLowerCase() : null;
}

function singleLine(text, max) {
  const flat = String(text).replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

function parseArguments(value) {
  if (value && typeof value === 'object') return value;
  if (typeof value !== 'string') return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const DETAIL_KEYS = ['cmd', 'command', 'message', 'path', 'query', 'pattern', 'url', 'target', 'id'];

/**
 * A tool call as the tab shows it: its name, the most telling argument, and
 * the full command for command tools so a running process can be matched to it.
 */
export function summarizeCodexCall(item) {
  const name = String(item?.name || item?.type || 'tool');
  let command = null;
  let detail = null;
  if (item?.type === 'local_shell_call') {
    const argv = item.action?.command;
    command = Array.isArray(argv) ? argv.join(' ') : null;
  } else if (item?.type === 'custom_tool_call') {
    // Free-form input (a patch, a script): show its first line.
    detail = typeof item.input === 'string' ? singleLine(item.input.split('\n').find((line) => line.trim()) || '', 140) || null : null;
  } else {
    const args = parseArguments(item?.arguments);
    if (typeof args.cmd === 'string') command = args.cmd;
    else if (Array.isArray(args.command)) command = args.command.join(' ');
    else if (typeof args.command === 'string' && /shell|exec/.test(name)) command = args.command;
    if (name === 'write_stdin' && args.session_id !== undefined) detail = `session ${args.session_id}`;
    if (name === 'wait_agent' && Array.isArray(args.targets)) detail = args.targets.join(', ');
    for (const key of DETAIL_KEYS) {
      if (detail) break;
      if (typeof args[key] === 'string' && args[key].trim()) detail = singleLine(args[key], 140);
    }
  }
  if (command && /^\S*(?:bash|zsh|sh)\s+-l?c\s+/.test(command)) command = command.replace(/^\S*(?:bash|zsh|sh)\s+-l?c\s+/, '').replace(/^'([\s\S]*)'$/, '$1');
  if (command && !detail) detail = singleLine(command, 140);
  return { name, detail, command };
}

/** The text a user typed, from a `user_message` event or a `UserMessage` item; null for injected context. */
function userText(payload) {
  let text = null;
  if (payload?.type === 'user_message' && typeof payload.message === 'string') text = payload.message;
  else if (payload?.type === 'item_completed' && payload.item?.type === 'UserMessage' && Array.isArray(payload.item.content)) {
    text = payload.item.content.filter((part) => part?.type === 'text' && typeof part.text === 'string').map((part) => part.text).join('\n');
  }
  if (!text || !text.trim() || text.trimStart().startsWith('<')) return null;
  return singleLine(text, 300);
}

function emptyState() {
  return {
    meta: null,
    turn: { state: 'unknown', outcome: null, at: null },
    model: null,
    firstPrompt: null,
    lastPrompt: null,
    lastActivityAt: null,
    // call_id -> { name, detail, command, at }
    pending: new Map(),
    // call_id -> command, for calls whose output may name a background session
    commands: new Map(),
    // session id -> { command, status, at }
    sessions: new Map(),
  };
}

function applySessionStates(state, sessions, full, at) {
  if (!sessions || typeof sessions !== 'object') return;
  if (full) {
    for (const [id, session] of state.sessions) if (!(id in sessions)) session.status = 'exited';
  }
  for (const [id, info] of Object.entries(sessions)) {
    const status = String(info?.status || '').toLowerCase() || 'running';
    const known = state.sessions.get(id);
    if (known) known.status = status;
    else state.sessions.set(id, { command: null, status, at });
  }
}

/** Updates `state` with one rollout line. */
export function applyRolloutEntry(state, entry) {
  const at = parseTime(entry?.timestamp);
  if (at) state.lastActivityAt = Math.max(state.lastActivityAt ?? 0, at);
  const payload = entry?.payload;
  if (!payload || typeof payload !== 'object') return;

  if (entry.type === 'session_meta') {
    const source = payload.source && typeof payload.source === 'object' ? payload.source.subagent?.thread_spawn : null;
    state.meta = {
      id: typeof payload.id === 'string' ? payload.id : null,
      cwd: typeof payload.cwd === 'string' ? payload.cwd : null,
      originator: typeof payload.originator === 'string' ? payload.originator : null,
      cliVersion: typeof payload.cli_version === 'string' ? payload.cli_version : null,
      parentThreadId: typeof payload.parent_thread_id === 'string' ? payload.parent_thread_id : source?.parent_thread_id ?? null,
      nickname: typeof payload.agent_nickname === 'string' ? payload.agent_nickname : source?.agent_nickname ?? null,
      role: typeof payload.agent_role === 'string' ? payload.agent_role : source?.agent_role ?? null,
      depth: Number.isInteger(source?.depth) ? source.depth : null,
      startedAt: parseTime(payload.timestamp) ?? at,
    };
    return;
  }

  if (entry.type === 'turn_context') {
    if (typeof payload.model === 'string') state.model = payload.model;
    return;
  }

  if (entry.type === 'world_state') {
    applySessionStates(state, payload.state?.command_sessions?.sessions, payload.full === true, at);
    return;
  }

  if (entry.type === 'event_msg') {
    if (payload.type === 'task_started') {
      state.turn = { state: 'active', outcome: null, at };
    } else if (payload.type === 'task_complete') {
      state.turn = { state: 'done', outcome: 'completed', at };
      state.pending.clear();
    } else if (payload.type === 'turn_aborted') {
      state.turn = { state: 'done', outcome: payload.reason === 'interrupted' || !payload.reason ? 'interrupted' : 'failed', at };
      state.pending.clear();
    }
    const text = userText(payload);
    if (text) {
      state.firstPrompt ??= text;
      state.lastPrompt = text;
    }
    return;
  }

  if (entry.type !== 'response_item') return;
  const callId = typeof payload.call_id === 'string' ? payload.call_id : null;
  if (payload.type === 'function_call' || payload.type === 'custom_tool_call' || payload.type === 'local_shell_call') {
    if (!callId) return;
    const call = summarizeCodexCall(payload);
    state.pending.set(callId, { ...call, at });
    if (call.command) state.commands.set(callId, call.command);
    // A thread that never reports its calls' outputs (killed mid-call) must not grow without bound.
    while (state.pending.size > MAX_PENDING) state.pending.delete(state.pending.keys().next().value);
    while (state.commands.size > MAX_PENDING) state.commands.delete(state.commands.keys().next().value);
  } else if (payload.type === 'function_call_output' || payload.type === 'custom_tool_call_output' || payload.type === 'local_shell_call_output') {
    if (!callId) return;
    state.pending.delete(callId);
    const output = typeof payload.output === 'string' ? payload.output : JSON.stringify(payload.output ?? '');
    const running = /Process running with session ID (\d+)/.exec(output);
    if (running) {
      const known = state.sessions.get(running[1]);
      const command = state.commands.get(callId) ?? known?.command ?? null;
      state.sessions.set(running[1], { command, status: known?.status === 'exited' ? 'exited' : 'running', at });
    }
    state.commands.delete(callId);
  }
}

/**
 * Reads a rollout incrementally: each `update()` parses only the lines added
 * since the last one, and starts over when the file shrank or was replaced.
 */
export class RolloutReader {
  constructor(file) {
    this.file = file;
    this.reset();
  }

  reset() {
    this.offset = 0;
    this.ino = null;
    this.rest = '';
    this.decoder = new StringDecoder('utf8');
    this.state = emptyState();
  }

  /** Reads new lines and returns the thread's state, or null when the file is gone. */
  update() {
    let fd;
    try {
      fd = fs.openSync(this.file, 'r');
    } catch {
      return null;
    }
    try {
      const stat = fs.fstatSync(fd);
      if (stat.ino !== this.ino || stat.size < this.offset) {
        this.reset();
        this.ino = stat.ino;
        if (stat.size > FIRST_READ_BYTES) {
          // Keep the opening line for the thread's metadata, then read only the recent end.
          this.readLines(fd, 0, Math.min(stat.size, 256 * 1024), { firstLineOnly: true });
          this.offset = stat.size - FIRST_READ_BYTES;
          this.rest = '';
          this.decoder = new StringDecoder('utf8');
          this.skipPartial = true;
        }
      }
      if (stat.size > this.offset) this.readLines(fd, this.offset, stat.size);
      return this.state;
    } finally {
      fs.closeSync(fd);
    }
  }

  readLines(fd, start, end, { firstLineOnly = false } = {}) {
    const chunkSize = 1024 * 1024;
    for (let pos = start; pos < end; pos += chunkSize) {
      const length = Math.min(chunkSize, end - pos);
      const buf = Buffer.alloc(length);
      const read = fs.readSync(fd, buf, 0, length, pos);
      const text = this.rest + this.decoder.write(buf.subarray(0, read));
      const lines = text.split('\n');
      this.rest = lines.pop();
      for (const line of lines) {
        if (this.skipPartial) {
          // The first line after a jump is cut off at the front.
          this.skipPartial = false;
          continue;
        }
        if (!line.trim()) continue;
        let entry;
        try {
          entry = JSON.parse(line);
        } catch {
          continue;
        }
        applyRolloutEntry(this.state, entry);
        if (firstLineOnly) return;
      }
      if (!firstLineOnly) this.offset = pos + read;
    }
  }
}

/** The command sessions a thread still has running in the background, as `{ id, command }`. */
export function runningSessions(state) {
  return [...state.sessions].filter(([, session]) => session.status === 'running').map(([id, session]) => ({ id, command: session.command }));
}

/** The calls a thread is waiting on, for the activity line. */
export function threadActivity(state) {
  if (state.turn.state !== 'active') return null;
  const tools = [...state.pending.values()].map(({ name, detail, command }) => ({ name, detail, command }));
  if (tools.length) return { kind: 'tool', tools };
  return { kind: 'thinking' };
}

const ORIGINATOR_ORIGIN = [
  [/cloudcli/i, 'cloudcli'],
  [/vscode|jetbrains|cursor|windsurf|zed/i, 'ide'],
  [/desktop|codex_app|chatgpt/i, 'desktop'],
  [/exec|sdk|github|action/i, 'sdk'],
  [/cli|tui/i, 'terminal'],
];

/** Where a Codex thread was started, from its rollout's `originator`. */
export function codexOrigin(originator) {
  if (!originator) return null;
  for (const [pattern, origin] of ORIGINATOR_ORIGIN) if (pattern.test(originator)) return origin;
  return null;
}
