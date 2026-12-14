// Stops a Claude Code, Codex or Antigravity process or one of its commands, escalating to SIGKILL.

import * as procs from './processes.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, timeoutMs, intervalMs = 100) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (check()) return true;
    await sleep(intervalMs);
  }
  return check();
}

/** Sends a signal; false when the target no longer exists. */
function send(target, signal) {
  try {
    process.kill(target, signal);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    throw error;
  }
}

/**
 * SIGTERM, then SIGKILL if the target is still there after `graceMs`. With a
 * process group id the whole group is signalled and waited for.
 */
export async function terminate({ pid = null, pgid = null }, graceMs) {
  const target = pgid ? -pgid : pid;
  const alive = () => (pgid ? procs.isGroupAlive(pgid) : procs.isAlive(pid));
  if (!send(target, 'SIGTERM')) return { signal: null, exited: true };
  if (await waitFor(() => !alive(), graceMs)) return { signal: 'SIGTERM', exited: true };
  send(target, 'SIGKILL');
  return { signal: 'SIGKILL', exited: await waitFor(() => !alive(), 2000) };
}

const START_TOLERANCE_MS = 2500;
const sameProcess = (a, b) => a.pid === b.pid && (a.startedAt == null || b.startedAt == null || Math.abs(a.startedAt - b.startedAt) <= START_TOLERANCE_MS);

/** The nearest Claude Code, Codex or Antigravity process above `proc`, with its kind. */
function agentAbove(proc, byPid) {
  let parent = byPid.get(proc.ppid);
  for (let depth = 0; parent && depth < 64; depth += 1) {
    const agent = procs.agentOf(parent);
    if (agent) return { agent, proc: parent };
    parent = byPid.get(parent.ppid);
  }
  return null;
}

/**
 * Stops `root` and everything it started. A root that leads a process group
 * holding nothing but its own tree is signalled as a group, so children that
 * ignore their parent's end go too; anything else is signalled one process at
 * a time. Processes that outlive their parent are stopped afterwards, but only
 * while their pid still belongs to the process seen before (same start time).
 */
async function terminateTree(root, all, { graceMs, protectedPids, listProcesses }) {
  const children = procs.childrenByParent(all);
  const tree = procs.descendantsOf(root.pid, children).filter((proc) => !proc.zombie);
  const allowed = new Set([root.pid, ...tree.map((proc) => proc.pid)]);
  const ownsGroup = (pgid) => {
    const members = all.filter((proc) => proc.pgid === pgid && !proc.zombie);
    return members.length > 0 && members.every((proc) => allowed.has(proc.pid) && !protectedPids.includes(proc.pid));
  };
  const asGroup = root.pgid === root.pid && ownsGroup(root.pid);
  const result = await terminate(asGroup ? { pgid: root.pid } : { pid: root.pid }, graceMs);

  let leftovers = 0;
  const now = await listProcesses().catch(() => []);
  const current = new Map(now.map((proc) => [proc.pid, proc]));
  for (const proc of tree) {
    const live = current.get(proc.pid);
    if (!live || live.zombie || !sameProcess(live, proc) || protectedPids.includes(proc.pid)) continue;
    if (live.pgid === live.pid ? procs.isGroupAlive(live.pgid) : procs.isAlive(live.pid)) {
      await terminate(live.pgid === live.pid && ownsGroup(live.pid) ? { pgid: live.pid } : { pid: live.pid }, 2000);
      leftovers += 1;
    }
  }
  return { ...result, leftovers };
}

/**
 * Stops `{ kind, pid }` after checking it against a fresh process list.
 *
 * `process` must be a Claude Code, Codex or Antigravity process. A Claude
 * process is signalled alone and its leftover tool shells afterwards; Codex
 * gets SIGTERM, on which it ends its turn as interrupted and stops the
 * commands it runs; Antigravity is stopped with its process group, as
 * CloudCLI does. Either way, anything below it that survives is stopped too.
 *
 * `shell` must be a Claude Code tool shell whose parent is Claude, a command
 * running below a Codex or Antigravity process, or a command such a process
 * left running when it exited (`isLeftBehind`). It is stopped with what it started.
 */
export async function stopTarget(
  { kind, pid },
  {
    listProcesses = procs.listProcesses,
    graceMs = 5000,
    protectedPids = [process.pid, process.ppid],
    selfPid = process.pid,
    isLeftBehind = () => false,
  } = {},
) {
  if (!Number.isInteger(pid) || pid <= 1) return { ok: false, code: 'invalid', error: 'Invalid pid' };
  if (protectedPids.includes(pid)) return { ok: false, code: 'protected', error: 'Refusing to stop this process' };

  const all = await listProcesses();
  const byPid = new Map(all.map((proc) => [proc.pid, proc]));
  // CloudCLI and everything it runs under (a terminal agent that started the server): stopping one stops CloudCLI.
  const ancestors = procs.selfAndAncestors(selfPid, byPid);
  if (ancestors.has(pid)) return { ok: false, code: 'protected', error: 'Refusing to stop a process CloudCLI runs under' };
  protectedPids = [...new Set([...protectedPids, ...ancestors])];
  const target = byPid.get(pid);
  if (!target || target.zombie) return { ok: false, code: 'not_found', error: 'The process is no longer running' };
  const options = { graceMs, protectedPids, listProcesses };

  if (kind === 'process') {
    const agent = procs.agentOf(target);
    if (!agent) return { ok: false, code: 'rejected', error: 'Not a Claude Code, Codex or Antigravity process' };
    if (agent !== 'claude') {
      const result = await terminateTree(target, all, options);
      return { ok: result.exited, kind, agent, pid, signal: result.signal, exited: result.exited, shellsStopped: result.leftovers };
    }
    const shellGroups = all
      .filter((proc) => proc.ppid === pid && procs.isToolShell(proc.args) && proc.pgid === proc.pid)
      .map((proc) => proc.pgid);
    const result = await terminate({ pid }, graceMs);
    let shellsStopped = 0;
    for (const pgid of shellGroups) {
      if (!procs.isGroupAlive(pgid)) continue;
      await terminate({ pgid }, 2000);
      shellsStopped += 1;
    }
    return { ok: result.exited, kind, agent, pid, signal: result.signal, exited: result.exited, shellsStopped };
  }

  if (kind === 'shell') {
    const parent = byPid.get(target.ppid);
    if (procs.isToolShell(target.args) && parent && procs.isClaudeProcess(parent)) {
      // The shell leads its own process group, so its command's children go too.
      const result = await terminate(target.pgid === target.pid ? { pgid: target.pgid } : { pid }, graceMs);
      return { ok: result.exited, kind, agent: 'claude', pid, signal: result.signal, exited: result.exited };
    }
    const owner = procs.agentOf(target) ? null : agentAbove(target, byPid);
    const ownedCommand = owner && owner.agent !== 'claude';
    if (!ownedCommand && !isLeftBehind(target, byPid)) {
      return { ok: false, code: 'rejected', error: 'Not a command of a Claude Code, Codex or Antigravity process' };
    }
    const result = await terminateTree(target, all, options);
    return { ok: result.exited, kind, agent: owner?.agent ?? null, pid, signal: result.signal, exited: result.exited };
  }

  return { ok: false, code: 'invalid', error: 'Unknown target kind' };
}
