// Codex and Antigravity processes: who they are, what they run, and what they leave behind.

import * as procs from './processes.js';
import { RolloutReader, codexOrigin, rolloutThreadId, runningSessions, threadActivity } from './codex.js';

// A Codex app-server with no thread open is a short-lived helper (model list, a probe) until it has run this long.
const HELPER_GRACE_MS = 15 * 1000;
// `ps` start times are derived from elapsed seconds, so two reads of one process can differ by about a second.
const START_TOLERANCE_MS = 2500;
const READER_IDLE_MS = 10 * 60 * 1000;
const FINISHED_LIMIT = 20;
const BYPASS_FLAGS = /(?:^|\s)(?:--dangerously-skip-permissions|--dangerously-bypass-approvals-and-sandbox|--yolo)(?=\s|$)/;

const normalize = (text) => String(text || '').replace(/\s+/g, ' ').trim();

export const sameProcess = (a, b) =>
  a && b && a.pid === b.pid && (a.startedAt == null || b.startedAt == null || Math.abs(a.startedAt - b.startedAt) <= START_TOLERANCE_MS);

/** Agent processes of one kind that no other process of the same kind runs below. */
export function topLevel(all, byPid, isAgent) {
  const agents = all.filter((proc) => !proc.zombie && isAgent(proc));
  const pids = new Set(agents.map((proc) => proc.pid));
  return agents.filter((proc) => {
    let parent = byPid.get(proc.ppid);
    for (let depth = 0; parent && depth < 64; depth += 1) {
      if (pids.has(parent.pid)) return false;
      parent = byPid.get(parent.ppid);
    }
    return true;
  });
}

/**
 * Finds the candidate whose command matches a running process's: equal, or
 * one starting with the other (a shell runs `sleep 9 # note` as `sleep 9`).
 */
export function matchCommand(candidates, text) {
  const shown = normalize(text);
  if (!shown) return null;
  const exact = candidates.find((candidate) => normalize(candidate.command) === shown);
  if (exact) return exact;
  if (shown.length < 3) return null;
  return candidates.find((candidate) => {
    const command = normalize(candidate.command);
    return command && (command.startsWith(shown) || shown.startsWith(command) || shown.endsWith(` ${command}`));
  }) ?? null;
}

function publicActivity(activity) {
  if (!activity) return null;
  if (activity.kind !== 'tool') return activity;
  return { kind: 'tool', tools: activity.tools.map(({ name, detail }) => ({ name, detail })) };
}

function shellRecord(proc, extra) {
  return { pid: proc.pid, pgid: proc.pgid, startedAt: proc.startedAt, cpu: proc.cpu, ...extra };
}

function baseEntry(agent, proc, extra) {
  return {
    agent,
    pid: proc.pid,
    ppid: proc.ppid,
    startedAt: proc.startedAt,
    cpu: proc.cpu,
    rssKb: proc.rssKb,
    entrypoint: null,
    version: null,
    sessionId: null,
    title: null,
    lastPrompt: null,
    transcriptFound: false,
    turn: { state: 'unknown', outcome: null, at: null, activity: null },
    agents: [],
    finishedAgents: [],
    finishedCount: 0,
    workflows: [],
    finishedWorkflowCount: 0,
    shells: [],
    ...extra,
  };
}

function hostOrigin(proc, byPid, hostPid, hostMarker) {
  if (hostPid && proc.ppid === hostPid) return 'cloudcli';
  const parent = byPid.get(proc.ppid);
  return parent && hostMarker.test(parent.args) ? 'cloudcli' : null;
}

export function createAgentCollector(deps) {
  const readers = new Map();
  // pid -> what an agent was running, so commands an agent leaves behind when it exits stay visible.
  const remembered = new Map();

  const readThread = (file, now) => {
    let reader = readers.get(file);
    if (!reader) {
      reader = new RolloutReader(file);
      readers.set(file, reader);
    }
    reader.touched = now;
    return reader.update();
  };

  async function collectCodex({ all, byPid, children, now, includeFinished }) {
    const tops = topLevel(all, byPid, (proc) => Boolean(procs.codexMode(proc)));
    if (!tops.length) return [];
    const families = tops.map((top) => {
      const tree = procs.descendantsOf(top.pid, children).filter((proc) => !proc.zombie);
      const family = [top, ...tree.filter((proc) => procs.codexMode(proc))];
      return { top, tree, family };
    });
    const openFiles = await deps.readOpenFiles(families.flatMap(({ family }) => family.map((proc) => proc.pid)), deps.platform).catch(() => new Map());

    const entries = [];
    for (const { top, tree, family } of families) {
      const familyPids = new Set(family.map((proc) => proc.pid));
      const files = [...new Set(family.flatMap((proc) => openFiles.get(proc.pid) || []).filter((file) => rolloutThreadId(file)))];
      const threads = files.map((file) => readThread(file, now)).filter((state) => state?.meta?.id);
      const ids = new Set(threads.map((state) => state.meta.id));
      const roots = threads.filter((state) => !state.meta.parentThreadId || !ids.has(state.meta.parentThreadId));
      const main = roots.sort((a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0))[0] ?? null;
      const subs = threads.filter((state) => state !== main);

      const mode = procs.codexMode(top);
      if (!main && mode === 'app-server' && top.startedAt && now - top.startedAt < HELPER_GRACE_MS) continue;

      // Commands Codex is waiting on (foreground) or that run on in the background, per thread.
      const candidates = [];
      for (const state of threads) {
        const agentId = state === main ? null : state.meta.id;
        for (const call of state.pending.values()) if (call.command) candidates.push({ command: call.command, background: false, agentId, session: null });
        for (const session of runningSessions(state)) if (session.command) candidates.push({ command: session.command, background: true, agentId, session: session.id });
      }

      const shells = [];
      for (const proc of tree) {
        if (familyPids.has(proc.pid) || !familyPids.has(proc.ppid)) continue;
        const command = procs.commandText(proc);
        const match = matchCommand(candidates, command);
        const sid = deps.readSessionId(proc.pid, deps.platform);
        // Codex starts each command in a session of its own; its MCP servers stay in Codex's session.
        if (!match && sid !== proc.pid && !procs.isShell(proc)) continue;
        shells.push(shellRecord(proc, {
          command: match?.command ?? command,
          background: match ? match.background : true,
          agentId: match?.agentId ?? null,
          taskId: null,
          execSession: match?.session ?? null,
        }));
      }

      const agents = subs.map((state) => {
        const turn = state.turn;
        const running = turn.state !== 'done';
        const parentId = state.meta.parentThreadId && state.meta.parentThreadId !== main?.meta.id ? state.meta.parentThreadId : null;
        return {
          ownerPid: top.pid,
          id: state.meta.id,
          description: state.firstPrompt || state.meta.nickname || state.meta.id,
          nickname: state.meta.nickname,
          agentType: state.meta.role,
          shape: null,
          depth: state.meta.depth ?? (parentId ? 2 : 1),
          parentId,
          model: state.model,
          startedAt: state.meta.startedAt ?? state.lastActivityAt ?? top.startedAt,
          lastActivityAt: state.lastActivityAt ?? state.meta.startedAt ?? now,
          state: running ? 'running' : turn.outcome === 'interrupted' ? 'interrupted' : turn.outcome === 'failed' ? 'failed' : 'completed',
          endedAt: running ? null : turn.at,
          activity: running ? publicActivity(threadActivity(state)) : null,
        };
      });
      const runningAgents = agents.filter((agent) => agent.state === 'running').sort((a, b) => a.startedAt - b.startedAt);
      const finished = agents.filter((agent) => agent.state !== 'running').sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0));

      const turn = main?.turn ?? { state: 'unknown', outcome: null, at: null };
      let status = 'idle';
      if (turn.state === 'active') status = 'working';
      else if (runningAgents.length || shells.length || (main && runningSessions(main).length)) status = 'background';

      entries.push(baseEntry('codex', top, {
        mode,
        bypass: BYPASS_FLAGS.test(top.args),
        origin: hostOrigin(top, byPid, deps.hostPid, deps.hostMarker) ?? codexOrigin(main?.meta.originator) ?? 'unknown',
        entrypoint: main?.meta.originator ?? null,
        version: main?.meta.cliVersion ?? null,
        model: main?.model ?? null,
        sessionId: main?.meta.id ?? null,
        cwd: main?.meta.cwd ?? (await deps.readCwd(top.pid, deps.platform).catch(() => null)),
        lastPrompt: main?.lastPrompt ?? main?.firstPrompt ?? null,
        transcriptFound: Boolean(main),
        status,
        turn: { state: turn.state, outcome: turn.outcome ?? null, at: turn.at ?? null, activity: main ? publicActivity(threadActivity(main)) : null },
        agents: runningAgents,
        finishedAgents: includeFinished ? finished.slice(0, FINISHED_LIMIT) : [],
        finishedCount: finished.length,
        backgroundSessions: main ? runningSessions(main).length : 0,
        shells,
      }));
    }
    return entries;
  }

  async function collectAntigravity({ all, byPid, children }) {
    const tops = topLevel(all, byPid, (proc) => Boolean(procs.antigravityMode(proc)));
    const entries = [];
    for (const top of tops) {
      const tree = procs.descendantsOf(top.pid, children).filter((proc) => !proc.zombie);
      const family = new Set([top.pid, ...tree.filter((proc) => procs.antigravityMode(proc)).map((proc) => proc.pid)]);
      // Everything agy starts itself: commands (a shell, or a process leading its own session) and
      // helper processes. What those start in turn belongs to them.
      const shells = tree
        .filter((proc) => !family.has(proc.pid) && family.has(proc.ppid))
        .map((proc) => {
          const sid = deps.readSessionId(proc.pid, deps.platform);
          const kind = procs.isShell(proc) || sid === proc.pid ? 'command' : 'process';
          return shellRecord(proc, { command: procs.commandText(proc), background: null, kind, agentId: null, taskId: null, execSession: null });
        });
      const mode = procs.antigravityMode(top);
      let status = 'idle';
      if (mode === 'acp') status = 'working';
      else if (shells.length) status = 'background';
      entries.push(baseEntry('antigravity', top, {
        mode,
        bypass: BYPASS_FLAGS.test(top.args),
        origin: hostOrigin(top, byPid, deps.hostPid, deps.hostMarker) ?? (mode === 'acp' ? 'unknown' : 'terminal'),
        cwd: await deps.readCwd(top.pid, deps.platform).catch(() => null),
        status,
        turn: { state: mode === 'acp' ? 'active' : 'unknown', outcome: null, at: null, activity: null },
        shells,
      }));
    }
    return entries;
  }

  /**
   * Remembers the commands of live agents and returns cards for commands whose
   * agent has exited while they keep running (same pid and start time).
   */
  function leftBehind(entries, byPid, children) {
    for (const entry of entries) {
      if (entry.agent === 'claude' || entry.orphan) continue;
      const base = {
        agent: entry.agent,
        owner: { pid: entry.pid, startedAt: entry.startedAt },
        sessionId: entry.sessionId,
        cwd: entry.cwd,
        title: entry.title,
        lastPrompt: entry.lastPrompt,
      };
      for (const shell of entry.shells) {
        remembered.set(shell.pid, { ...base, pid: shell.pid, startedAt: shell.startedAt, command: shell.command, execSession: shell.execSession ?? null });
        // What the command started: when the agent goes, a command's shell may go with it (its terminal
        // hangs up) while what it ran lives on.
        for (const proc of procs.descendantsOf(shell.pid, children)) {
          if (proc.zombie) continue;
          remembered.set(proc.pid, { ...base, pid: proc.pid, startedAt: proc.startedAt, command: procs.commandText(proc), execSession: null });
        }
      }
    }
    const survivors = new Map();
    for (const [pid, info] of remembered) {
      const proc = byPid.get(pid);
      if (!proc || proc.zombie || !sameProcess(proc, info)) {
        remembered.delete(pid);
        continue;
      }
      if (sameProcess(byPid.get(info.owner.pid), info.owner)) continue;
      survivors.set(pid, { proc, info });
    }
    const cards = new Map();
    for (const { proc, info } of survivors.values()) {
      // Only the topmost survivor of each chain: what runs below it goes with it.
      let parent = byPid.get(proc.ppid);
      let below = false;
      for (let depth = 0; parent && depth < 64; depth += 1) {
        if (survivors.has(parent.pid)) {
          below = true;
          break;
        }
        parent = byPid.get(parent.ppid);
      }
      if (below) continue;
      const key = `${info.agent}:${info.owner.pid}`;
      if (!cards.has(key)) {
        cards.set(key, baseEntry(info.agent, { pid: null, ppid: null, startedAt: info.owner.startedAt, cpu: null, rssKb: null }, {
          orphan: true,
          ownerPid: info.owner.pid,
          origin: 'unknown',
          sessionId: info.sessionId,
          cwd: info.cwd,
          title: info.title,
          lastPrompt: info.lastPrompt,
          transcriptFound: true,
          status: 'background',
          turn: { state: 'done', outcome: 'exited', at: null, activity: null },
        }));
      }
      cards.get(key).shells.push(shellRecord(proc, { command: info.command, background: true, agentId: null, taskId: null, execSession: info.execSession }));
    }
    return [...cards.values()];
  }

  /** True when `proc` is a command an exited Codex or Antigravity process left running. */
  function isLeftBehind(proc, byPid) {
    const info = remembered.get(proc.pid);
    return Boolean(info && sameProcess(proc, info) && !sameProcess(byPid.get(info.owner.pid), info.owner));
  }

  function prune(now) {
    for (const [file, reader] of readers) if (now - (reader.touched ?? 0) > READER_IDLE_MS) readers.delete(file);
  }

  return { collectCodex, collectAntigravity, leftBehind, isLeftBehind, prune };
}
