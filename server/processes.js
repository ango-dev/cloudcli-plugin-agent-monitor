// Process discovery: finds Claude Code CLI processes and the tool shells they run.

import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';

const COMMAND_TIMEOUT_MS = 5000;

const PS = fs.existsSync('/bin/ps') ? '/bin/ps' : 'ps';
const LSOF = fs.existsSync('/usr/sbin/lsof') ? '/usr/sbin/lsof' : 'lsof';

/**
 * Runs a command and resolves with its stdout. With `allowFailure`, a non-zero
 * exit still resolves with whatever was printed (lsof exits 1 when some of the
 * requested pids are gone, but reports the rest).
 */
function run(file, args, { allowFailure = false } = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { timeout: COMMAND_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, LC_ALL: 'C' } },
      (error, stdout) => {
        if (error && !(allowFailure && typeof stdout === 'string')) {
          reject(error);
          return;
        }
        resolve(stdout || '');
      },
    );
  });
}

/** Parses a `ps` elapsed time (`[[dd-]hh:]mm:ss`) into seconds. */
export function parseEtime(value) {
  const match = /^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/.exec(String(value).trim());
  if (!match) return null;
  const [, days = '0', hours = '0', minutes, seconds] = match;
  return ((Number(days) * 24 + Number(hours)) * 60 + Number(minutes)) * 60 + Number(seconds);
}

const PS_LINE = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(\S+)\s+([\d.,]+)\s+(\d+)\s+(.*)$/;

/**
 * Parses `ps -o pid=,ppid=,pgid=,stat=,etime=,pcpu=,rss=,args=` output.
 * `zombie` marks processes that have exited but not been collected by their parent.
 */
export function parsePsOutput(text, now = Date.now()) {
  const processes = [];
  for (const line of text.split('\n')) {
    const match = PS_LINE.exec(line);
    if (!match) continue;
    const elapsed = parseEtime(match[5]);
    processes.push({
      pid: Number(match[1]),
      ppid: Number(match[2]),
      pgid: Number(match[3]),
      zombie: match[4].startsWith('Z'),
      startedAt: elapsed === null ? null : now - elapsed * 1000,
      cpu: Number(match[6].replace(',', '.')),
      rssKb: Number(match[7]),
      args: match[8].trim(),
    });
  }
  return processes;
}

/** Parses `ps -o pid=,comm=` output into a pid to command-name map. */
export function parseCommOutput(text) {
  const names = new Map();
  for (const line of text.split('\n')) {
    const match = /^\s*(\d+)\s(.*)$/.exec(line);
    if (match) names.set(Number(match[1]), match[2].trim());
  }
  return names;
}

function baseName(file) {
  return String(file).split(/[\\/]/).pop();
}

const CLAUDE_BINARIES = new Set(['claude', 'claude.exe']);

/**
 * True for a Claude Code CLI process: the native `claude` binary, or Node/Bun
 * running the npm package's JavaScript entry point.
 */
export function isClaudeProcess({ comm = '', args = '' }) {
  if (CLAUDE_BINARIES.has(baseName(comm.trim()))) return true;
  if (CLAUDE_BINARIES.has(baseName(args.split(/\s+/)[0] || ''))) return true;
  return /@anthropic-ai[\\/]claude-(?:code|agent-sdk)[\\/]cli\.m?js(?:\s|$)/.test(args);
}

/** Splits a `ps` command line into words. Paths with spaces split too, which is fine for the checks below. */
function words(args) {
  return String(args).trim().split(/\s+/).filter(Boolean);
}

const CODEX_BINARIES = new Set(['codex', 'codex.exe']);
const CODEX_LAUNCHER = /@openai[\\/]codex[\\/]bin[\\/]codex\.js$/;
// Subcommands that answer and exit without running an agent turn.
const CODEX_UTILITY_COMMANDS = new Set([
  'login', 'logout', 'mcp', 'completion', 'debug', 'apply', 'a', 'help', 'features', 'update', 'sandbox',
  'generate-ts', 'generate-json-schema', 'cloud', 'responses-api-proxy', 'stdio-to-uds',
]);
const AGY_BINARIES = new Set(['agy', 'agy.exe']);
const AGY_UTILITY_COMMANDS = new Set(['models', 'update', 'help', 'version', 'login', 'logout', 'install', 'uninstall']);
const VERSION_FLAGS = new Set(['--version', '-V', '-v', '--help', '-h']);

/**
 * The words after the program name, or null when `args` does not start one of
 * `binaries` (also when run as `node <launcher>`, for `launcher`).
 */
function argsAfter(args, binaries, launcher) {
  const list = words(args);
  if (!list.length) return null;
  if (binaries.has(baseName(list[0]))) return list.slice(1);
  if (launcher) {
    // `node [flags] <launcher> ...`: the launcher must be the script Node runs, not an argument of another one.
    const index = list.findIndex((word) => launcher.test(word));
    if (index > 0 && list.slice(1, index).every((word) => word.startsWith('-'))) return list.slice(index + 1);
  }
  return null;
}

/**
 * How a Codex CLI process was started: `app-server` (CloudCLI's chats and
 * IDEs), `exec` (one-shot runs) or `cli` (the interactive terminal UI), or
 * null for anything else, including Codex's own helpers such as the Linux
 * sandbox and subcommands that exit at once (`codex login`, `codex --version`).
 */
export function codexMode({ args = '' }) {
  const rest = argsAfter(args, CODEX_BINARIES, CODEX_LAUNCHER);
  if (!rest) return null;
  if (rest.some((word) => VERSION_FLAGS.has(word))) return null;
  const sub = rest.find((word) => !word.startsWith('-'));
  if (sub && CODEX_UTILITY_COMMANDS.has(sub)) return null;
  if (sub === 'app-server') return rest.some((word) => CODEX_UTILITY_COMMANDS.has(word)) ? null : 'app-server';
  if (sub === 'exec' || sub === 'e') return 'exec';
  return 'cli';
}

/**
 * How a Google Antigravity CLI process was started: `acp` (CloudCLI runs one
 * `agy acp` per chat turn) or `cli` (the terminal UI), or null for anything
 * else, including subcommands that exit at once (`agy models`, `agy --version`).
 */
export function antigravityMode({ args = '' }) {
  const rest = argsAfter(args, AGY_BINARIES, null);
  if (!rest) return null;
  if (rest.some((word) => VERSION_FLAGS.has(word))) return null;
  const sub = rest.find((word) => !word.startsWith('-'));
  if (sub && AGY_UTILITY_COMMANDS.has(sub)) return null;
  return rest.includes('acp') ? 'acp' : 'cli';
}

/** Which coding agent a process is: `claude`, `codex`, `antigravity`, or null. */
export function agentOf(proc) {
  if (isClaudeProcess(proc)) return 'claude';
  if (codexMode(proc)) return 'codex';
  if (antigravityMode(proc)) return 'antigravity';
  return null;
}

const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'ash', 'pwsh', 'powershell', 'powershell.exe', 'pwsh.exe', 'cmd.exe']);

/** True when the process is a shell, by its program name (`/bin/bash -lc ...`, `-zsh`). */
export function isShell({ args = '' }) {
  const first = words(args)[0] || '';
  return SHELLS.has(baseName(first).replace(/^-/, ''));
}

/**
 * The command a process runs, for display: the script of `<shell> -c <script>`
 * (or `-lc`), otherwise the whole command line.
 */
export function commandText({ args = '' }) {
  const text = String(args).trim();
  if (!isShell({ args: text })) return decodePsEscapes(text);
  const match = /^\S+(?:\s+--?[a-zA-Z][a-zA-Z-]*)*?\s+-[a-zA-Z]*c\s+([\s\S]+)$/.exec(text);
  return decodePsEscapes(match ? match[1] : text);
}

/** True for the shell Claude Code wraps around a Bash tool command. */
export function isToolShell(args) {
  return /[\\/]shell-snapshots[\\/]snapshot-/.test(args);
}

/** Undoes the octal escapes macOS `ps` prints for control characters such as newlines (`\012`). */
export function decodePsEscapes(text) {
  return text.replace(/\\(0[0-3][0-7]|177)/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)));
}

/**
 * Recovers the user-facing command from a Bash tool shell. Claude Code runs
 * `... && eval '<command>' < /dev/null && pwd -P >| <file>`, quoting single
 * quotes inside the command as '"'"' (or '\'').
 */
export function extractShellCommand(args) {
  const match = /\beval '((?:[^']|'"'"'|'\\'')*)'(?=\s*(?:<|&&|\|\||;|$))/.exec(args);
  if (!match) return decodePsEscapes(args);
  return decodePsEscapes(match[1].replace(/'"'"'/g, "'").replace(/'\\''/g, "'"));
}

/** Extracts a background task id from a `.../tasks/<id>.output` path. */
export function taskIdFromOutputPath(file) {
  const match = /[\\/]tasks[\\/]([A-Za-z0-9_-]+)\.output$/.exec(file || '');
  return match ? match[1] : null;
}

/** Extracts the session id from `--resume <id>` or `--session-id <id>`. */
export function sessionIdFromArgs(args) {
  const match = /(?:^|\s)(?:--resume|-r|--session-id)(?:\s+|=)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?=\s|$)/i.exec(args);
  return match ? match[1] : null;
}

/** Lists every process with its parent, group, state, start time, usage and command line. */
export async function listProcesses(now = Date.now()) {
  const [table, comm] = await Promise.all([
    run(PS, ['-A', '-ww', '-o', 'pid=,ppid=,pgid=,stat=,etime=,pcpu=,rss=,args=']).catch((error) => {
      if (error.code === 'ENOENT') {
        throw new Error('`ps` was not found. Agent Monitor needs it to list processes; on Debian or Ubuntu, install the procps package.');
      }
      throw error;
    }),
    run(PS, ['-A', '-o', 'pid=,comm=']).catch(() => ''),
  ]);
  const names = parseCommOutput(comm);
  return parsePsOutput(table, now).map((proc) => ({ ...proc, comm: names.get(proc.pid) || '' }));
}

/** Parses `lsof -F` output (`p<pid>` then `n<name>` lines) into a pid to name map. */
export function parseLsofNames(text) {
  const names = new Map();
  let pid = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('p')) pid = Number(line.slice(1));
    else if (line.startsWith('n') && pid !== null && !names.has(pid)) names.set(pid, line.slice(1));
  }
  return names;
}

/** Resolves where each process's stdout points (a file, pipe or tty). */
export async function readStdoutTargets(pids, platform = process.platform) {
  if (!pids.length) return new Map();
  if (platform === 'linux') {
    const targets = new Map();
    for (const pid of pids) {
      try {
        targets.set(pid, fs.readlinkSync(`/proc/${pid}/fd/1`));
      } catch {
        // Gone, or not ours to inspect.
      }
    }
    return targets;
  }
  const out = await run(LSOF, ['-a', '-p', pids.join(','), '-d', '1', '-Fpn'], { allowFailure: true }).catch(() => '');
  return parseLsofNames(out);
}

/** Resolves a process's working directory. Only used when Claude Code left no session file. */
export async function readCwd(pid, platform = process.platform) {
  if (platform === 'linux') {
    try {
      return fs.readlinkSync(`/proc/${pid}/cwd`);
    } catch {
      return null;
    }
  }
  const out = await run(LSOF, ['-a', '-p', String(pid), '-d', 'cwd', '-Fpn'], { allowFailure: true }).catch(() => '');
  return parseLsofNames(out).get(pid) ?? null;
}

/**
 * The session id of a process (Linux only; null elsewhere or when unknown).
 * Codex starts each command it runs in a session of its own, which tells a
 * command apart from the MCP servers it also starts.
 */
export function readSessionId(pid, platform = process.platform) {
  if (platform !== 'linux') return null;
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    // pid (comm) state ppid pgrp session ...; comm may contain spaces and parentheses.
    const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    const sid = Number(fields[3]);
    return Number.isInteger(sid) ? sid : null;
  } catch {
    return null;
  }
}

/** Parses `lsof -F n` output into every file name it lists, per pid. */
export function parseLsofFiles(text) {
  const files = new Map();
  let pid = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('p')) {
      pid = Number(line.slice(1));
      if (!files.has(pid)) files.set(pid, []);
    } else if (line.startsWith('n') && pid !== null) {
      files.get(pid).push(line.slice(1));
    }
  }
  return files;
}

/** The files each process has open, as paths. Gone or foreign processes are left out. */
export async function readOpenFiles(pids, platform = process.platform) {
  if (!pids.length) return new Map();
  if (platform === 'linux') {
    const files = new Map();
    for (const pid of pids) {
      let fds;
      try {
        fds = fs.readdirSync(`/proc/${pid}/fd`);
      } catch {
        continue;
      }
      const paths = [];
      for (const fd of fds) {
        try {
          const target = fs.readlinkSync(`/proc/${pid}/fd/${fd}`);
          if (target.startsWith('/')) paths.push(target);
        } catch {
          // Closed meanwhile.
        }
      }
      files.set(pid, paths);
    }
    return files;
  }
  const out = await run(LSOF, ['-a', '-p', pids.join(','), '-d', '^txt,^mem,^cwd,^rtd', '-Fpn'], { allowFailure: true }).catch(() => '');
  return parseLsofFiles(out);
}

/** Every process below `pid` in the tree, nearest first. */
export function descendantsOf(pid, children) {
  const found = [];
  const queue = [...(children.get(pid) || [])];
  const seen = new Set([pid]);
  while (queue.length) {
    const proc = queue.shift();
    if (seen.has(proc.pid)) continue;
    seen.add(proc.pid);
    found.push(proc);
    queue.push(...(children.get(proc.pid) || []));
  }
  return found;
}

/**
 * `pid` and every process above it, from a process list. These run the
 * monitor (CloudCLI, and whatever started CloudCLI): stopping any of them
 * would take CloudCLI down, so they are never offered or signalled.
 */
export function selfAndAncestors(pid, byPid) {
  const found = new Set([pid]);
  let proc = byPid.get(pid);
  for (let depth = 0; proc && proc.ppid > 1 && depth < 64 && !found.has(proc.ppid); depth += 1) {
    found.add(proc.ppid);
    proc = byPid.get(proc.ppid);
  }
  return found;
}

/** Groups processes by parent pid. */
export function childrenByParent(all) {
  const children = new Map();
  for (const proc of all) {
    if (!children.has(proc.ppid)) children.set(proc.ppid, []);
    children.get(proc.ppid).push(proc);
  }
  return children;
}

/**
 * `ps` states of one process or of every process in a group, or null when
 * `ps` cannot be run.
 */
function readStates({ pid, pgid }) {
  let out;
  try {
    out = execFileSync(PS, ['-A', '-o', 'pid=,pgid=,stat='], {
      encoding: 'utf8',
      timeout: COMMAND_TIMEOUT_MS,
      env: { ...process.env, LC_ALL: 'C' },
    });
  } catch {
    return null;
  }
  const states = [];
  for (const line of out.split('\n')) {
    const match = /^\s*(\d+)\s+(\d+)\s+(\S+)/.exec(line);
    if (!match) continue;
    if (Number(pid === undefined ? match[2] : match[1]) === (pid ?? pgid)) states.push(match[3]);
  }
  return states;
}

// A zombie has exited and only waits for its parent to collect it. Inside a
// container without an init process nobody may ever do that, so it counts as gone.
const running = (states) => states === null || states.some((state) => !state.startsWith('Z'));

/** True while the pid runs (EPERM means it exists but belongs to someone else). */
export function isAlive(pid) {
  try {
    process.kill(pid, 0);
  } catch (error) {
    if (error.code !== 'EPERM') return false;
  }
  return running(readStates({ pid }));
}

/** True while any process in the group runs. */
export function isGroupAlive(pgid) {
  try {
    process.kill(-pgid, 0);
  } catch (error) {
    if (error.code !== 'EPERM') return false;
  }
  return running(readStates({ pgid }));
}
