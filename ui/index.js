// Agent Monitor tab. cloudcli imports this module from a blob URL, so it has no imports of its own.

const POLL_MS = 4000;
const QUIET_AFTER_MS = 5 * 60 * 1000;
const CONFIRM_MS = 6000;
const NOTICE_MS = 8000;
const FINISHED_KEY = 'agent-monitor:show-finished';
const FILTER_KEY = 'agent-monitor:agent-filter';
const AGENTS = ['claude', 'codex', 'antigravity'];

// One block per language, keyed by its code. A new language only needs a block here.
const STRINGS = {
  en: {
    units: { s: 's', m: 'm', h: 'h', d: 'd' },
    title: 'Agents',
    subtitle: 'Claude Code, Codex and Antigravity work that is still running',
    refresh: 'Refresh',
    showFinished: 'Show finished agents',
    updated: (ago) => `Updated ${ago} ago`,
    chipProcesses: 'Processes',
    chipBackground: 'In background',
    chipAgents: 'Agents running',
    chipWorkflows: 'Workflows',
    chipShells: 'Shells',
    agentName: { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity' },
    filterAll: 'All',
    filterLabel: 'Show agents',
    status: { working: 'Working', background: 'Background', idle: 'Idle' },
    statusHint: {
      working: 'A turn is in progress.',
      background: 'The turn has ended, but work is still running.',
      idle: 'Nothing is running in this process.',
    },
    origin: { cloudcli: 'cloudcli', terminal: 'Terminal', ide: 'IDE', desktop: 'Desktop', sdk: 'SDK', unknown: 'Other' },
    mode: { exec: 'exec', cli: 'terminal UI' },
    bypass: 'Bypass permissions',
    thisChat: 'This chat',
    thisProject: 'This project',
    agentTurn: (name) => `${name} turn`,
    leftBehind: (name) => `Left running by ${name}`,
    leftBehindHint: (pid) => `PID ${pid} has exited; these commands kept running without it.`,
    sessionShort: (id) => `thread ${id.slice(0, 8)}`,
    up: (d) => `up ${d}`,
    memory: (mb) => `${mb} MB`,
    lastPrompt: 'Last prompt',
    untitled: 'Untitled session',
    unknownSession: 'Unknown session',
    noTranscript: 'No transcript found for this session.',
    agents: 'Agents',
    workflows: 'Workflows',
    workflowAgents: (done, total) => `${done} of ${total} agents finished`,
    shells: 'Shells',
    commands: 'Commands',
    runningCount: (n) => `${n} running`,
    finishedCount: (n) => `${n} finished`,
    noRunningAgents: 'No agents running.',
    moreFinished: (n) => `${n} more finished`,
    moreFinishedWorkflows: (n) => `${n} more finished workflows`,
    state: {
      running: 'Running',
      completed: 'Completed',
      failed: 'Failed',
      interrupted: 'Interrupted',
      killed: 'Stopped',
      stopped: 'Stopped',
    },
    shape: { background: 'background', foreground: 'foreground' },
    viaParent: (name) => `from ${name}`,
    started: (ago) => `started ${ago} ago`,
    ended: (ago) => `ended ${ago} ago`,
    lastActivity: (ago) => `active ${ago} ago`,
    quiet: (d) => `quiet for ${d}`,
    now: 'Now',
    thinking: 'Thinking',
    responding: 'Writing',
    moreTools: (n) => `+${n} more`,
    shellBackground: 'background',
    shellForeground: 'current tool call',
    shellOfAgent: (name) => `tool call of ${name}`,
    shellCommand: 'command',
    shellProcess: 'process',
    task: (id) => `task ${id}`,
    execSession: (id) => `session ${id}`,
    runningFor: (d) => `running ${d}`,
    stop: 'Stop',
    confirmStop: 'Click again to stop',
    stopping: 'Stopping...',
    stopProcessHint:
      'Stops this Claude process together with its background agents and shells. cloudcli may show an error in that chat.',
    stopHint: {
      codex: 'Stops this Codex process and the commands it runs. Codex records the turn as interrupted; cloudcli may show an error in that chat.',
      antigravity: 'Stops this Antigravity turn and every process it started. cloudcli may show an error in that chat.',
    },
    stopShellHint: 'Stops this command and the processes it started.',
    stopTurnHint: 'Stops this turn through CloudCLI, as its Stop button does, so the chat records a stop rather than an error.',
    stopTaskHint: 'Stops this background task through CloudCLI, as the chat\'s stop for a task does.',
    notFromCloudcli: 'Not started by CloudCLI',
    notFromCloudcliHint: 'CloudCLI did not start this process. Stopping it ends work running outside CloudCLI.',
    runsCloudcli: 'Runs CloudCLI',
    runsCloudcliHint: 'CloudCLI runs under this process, so it cannot be stopped from here.',
    stoppedTurn: 'Stopped the turn through CloudCLI, as its Stop button does.',
    stoppedTask: (id) => `Stopped task ${id} through CloudCLI.`,
    stopped: (pid) => `Stopped PID ${pid}.`,
    killed: (pid) => `PID ${pid} ignored SIGTERM and was killed.`,
    stopFailed: (message) => `Could not stop: ${message}`,
    empty: 'No agents are running.',
    emptyHint: 'Claude Code, Codex and Antigravity show up here while they work, and afterwards for as long as background work keeps them alive.',
    emptyFiltered: (name) => `No ${name} processes are running.`,
    loading: 'Loading...',
    loadFailed: (message) => `Could not load status: ${message}`,
    unsupported: 'Agent Monitor needs macOS or Linux.',
  },
  ko: {
    units: { s: '초', m: '분', h: '시간', d: '일' },
    title: '에이전트',
    subtitle: '아직 실행 중인 Claude Code, Codex, Antigravity 작업',
    refresh: '새로고침',
    showFinished: '끝난 에이전트 보기',
    updated: (ago) => `${ago} 전 갱신`,
    chipProcesses: '프로세스',
    chipBackground: '백그라운드',
    chipAgents: '실행 중 에이전트',
    chipWorkflows: '워크플로',
    chipShells: '셸',
    agentName: { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity' },
    filterAll: '전체',
    filterLabel: '표시할 에이전트',
    status: { working: '작업 중', background: '백그라운드', idle: '대기' },
    statusHint: {
      working: '턴이 진행 중입니다.',
      background: '턴은 끝났지만 작업이 계속 돌고 있습니다.',
      idle: '이 프로세스에서 돌고 있는 작업이 없습니다.',
    },
    origin: { cloudcli: 'cloudcli', terminal: '터미널', ide: 'IDE', desktop: '데스크톱', sdk: 'SDK', unknown: '기타' },
    mode: { exec: 'exec', cli: '터미널 UI' },
    bypass: '권한 확인 건너뜀',
    thisChat: '이 채팅',
    thisProject: '이 프로젝트',
    agentTurn: (name) => `${name} 턴`,
    leftBehind: (name) => `${name}가 남기고 간 작업`,
    leftBehindHint: (pid) => `PID ${pid}는 종료됐지만 이 명령들은 계속 실행 중입니다.`,
    sessionShort: (id) => `스레드 ${id.slice(0, 8)}`,
    up: (d) => `${d}째 실행`,
    memory: (mb) => `${mb} MB`,
    lastPrompt: '마지막 요청',
    untitled: '제목 없는 세션',
    unknownSession: '세션을 알 수 없음',
    noTranscript: '이 세션의 대화 기록을 찾지 못했습니다.',
    agents: '에이전트',
    workflows: '워크플로',
    workflowAgents: (done, total) => `에이전트 ${total}개 중 ${done}개 완료`,
    shells: '셸',
    commands: '명령',
    runningCount: (n) => `${n}개 실행 중`,
    finishedCount: (n) => `${n}개 종료`,
    noRunningAgents: '실행 중인 에이전트가 없습니다.',
    moreFinished: (n) => `끝난 에이전트 ${n}개 더 있음`,
    moreFinishedWorkflows: (n) => `끝난 워크플로 ${n}개 더 있음`,
    state: {
      running: '실행 중',
      completed: '완료',
      failed: '실패',
      interrupted: '중단됨',
      killed: '중지됨',
      stopped: '중지됨',
    },
    shape: { background: '백그라운드', foreground: '포그라운드' },
    viaParent: (name) => `${name}에서 실행`,
    started: (ago) => `${ago} 전 시작`,
    ended: (ago) => `${ago} 전 종료`,
    lastActivity: (ago) => `${ago} 전 활동`,
    quiet: (d) => `${d}째 활동 없음`,
    now: '현재',
    thinking: '생각 중',
    responding: '답변 작성 중',
    moreTools: (n) => `외 ${n}개`,
    shellBackground: '백그라운드',
    shellForeground: '현재 도구 호출',
    shellOfAgent: (name) => `${name}의 도구 호출`,
    shellCommand: '명령',
    shellProcess: '프로세스',
    task: (id) => `작업 ${id}`,
    execSession: (id) => `세션 ${id}`,
    runningFor: (d) => `${d}째 실행 중`,
    stop: '중지',
    confirmStop: '한 번 더 누르면 중지',
    stopping: '중지하는 중',
    stopProcessHint:
      '이 Claude 프로세스를 중지합니다. 백그라운드 에이전트와 셸도 함께 끝납니다. cloudcli의 해당 채팅에 오류 메시지가 표시될 수 있습니다.',
    stopHint: {
      codex: '이 Codex 프로세스와 그 명령을 중지합니다. Codex는 턴을 중단됨으로 기록하며, cloudcli의 해당 채팅에 오류 메시지가 표시될 수 있습니다.',
      antigravity: '이 Antigravity 턴과 그 턴이 띄운 모든 프로세스를 중지합니다. cloudcli의 해당 채팅에 오류 메시지가 표시될 수 있습니다.',
    },
    stopShellHint: '이 명령과 이 명령이 띄운 프로세스를 중지합니다.',
    stopTurnHint: 'CloudCLI의 중지 버튼과 같은 방식으로 이 턴을 중지합니다. 채팅에는 오류가 아니라 중지로 기록됩니다.',
    stopTaskHint: 'CloudCLI 채팅의 작업 중지와 같은 방식으로 이 백그라운드 작업을 중지합니다.',
    notFromCloudcli: 'CloudCLI가 시작하지 않음',
    notFromCloudcliHint: 'CloudCLI가 시작한 프로세스가 아닙니다. 중지하면 CloudCLI 밖에서 실행 중인 작업이 끝납니다.',
    runsCloudcli: 'CloudCLI 실행 중',
    runsCloudcliHint: 'CloudCLI가 이 프로세스 아래에서 실행되므로 여기서 중지할 수 없습니다.',
    stoppedTurn: 'CloudCLI의 중지 버튼과 같은 방식으로 턴을 중지했습니다.',
    stoppedTask: (id) => `CloudCLI에서 작업 ${id}를 중지했습니다.`,
    stopped: (pid) => `PID ${pid}를 중지했습니다.`,
    killed: (pid) => `PID ${pid}가 SIGTERM에 응답하지 않아 강제로 종료했습니다.`,
    stopFailed: (message) => `중지하지 못했습니다: ${message}`,
    empty: '실행 중인 에이전트가 없습니다.',
    emptyHint: 'Claude Code, Codex, Antigravity가 작업하는 동안, 그리고 턴이 끝난 뒤에도 백그라운드 작업이 남아 있는 동안 여기에 표시됩니다.',
    emptyFiltered: (name) => `실행 중인 ${name} 프로세스가 없습니다.`,
    loading: '불러오는 중',
    loadFailed: (message) => `상태를 불러오지 못했습니다: ${message}`,
    unsupported: '에이전트 모니터는 macOS와 Linux에서만 동작합니다.',
  },
};

// Colours come from the host's theme variables, which are HSL triplets (used as hsl(var(--x))).
// Each has a fallback for the light or dark theme so the tab still works on a host without them.
// Status colours have no host variable apart from --destructive, so they are tuned here.
const STYLE = `
.am-root {
  --am-bg: var(--background, 60 14.3% 98.6%);
  --am-text: var(--foreground, 60 2.6% 7.6%);
  --am-surface: var(--card, 0 0% 100%);
  --am-subtle: var(--muted, 60 3.2% 93.9%);
  --am-muted: var(--muted-foreground, 50 2.9% 40.8%);
  --am-hover: var(--accent, 48 12.2% 92%);
  --am-border: var(--border, 60 1.7% 88.4%);
  --am-input: var(--input, 60 1.5% 87.3%);
  --am-ring: var(--ring, 15.1 55.6% 52.4%);
  --am-primary: var(--primary, 15.5 58.2% 43.1%);
  --am-danger: var(--destructive, 4.1 59.1% 44.1%);
  --am-on-danger: var(--destructive-foreground, 0 0% 100%);
  --am-info: var(--link, 218.4 61.3% 43.5%);
  --am-success: 145 63% 28%;
  --am-warning: 32 92% 33%;
  --am-radius: var(--radius, 0.625rem);
  /* The host's motion tokens: a decelerating curve, a near-critically damped spring, two durations. */
  --am-ease: var(--motion-ease, cubic-bezier(0.32, 0.72, 0, 1));
  --am-spring: var(--motion-spring, var(--am-ease));
  --am-fast: var(--motion-fast, 160ms);
  --am-base: var(--motion-base, 240ms);
  --am-sans: Geist, ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif;
  --am-mono: 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  box-sizing: border-box;
  height: 100%;
  overflow: auto;
  background: hsl(var(--am-bg));
  color: hsl(var(--am-text));
  font: 13px/1.5 var(--am-sans);
}
.am-root.am-dark {
  --am-bg: var(--background, 0 0% 8.2%);
  --am-text: var(--foreground, 45 11.8% 93.3%);
  --am-surface: var(--card, 60 1.6% 12.4%);
  --am-subtle: var(--muted, 0 0% 12.9%);
  --am-muted: var(--muted-foreground, 45 3.6% 56.1%);
  --am-hover: var(--accent, 0 1.2% 16.7%);
  --am-border: var(--border, 0 1.2% 15.9%);
  --am-input: var(--input, 30 1.9% 21.2%);
  --am-ring: var(--ring, 15.2 64.9% 63.1%);
  --am-primary: var(--primary, 15.2 64.9% 63.1%);
  --am-danger: var(--destructive, 9.9 72.5% 67.3%);
  --am-on-danger: var(--destructive-foreground, 40 5.7% 10.4%);
  --am-info: var(--link, 217.1 88.7% 75.7%);
  --am-success: 142 42% 56%;
  --am-warning: 36 72% 60%;
}
.am-root *, .am-root *::before, .am-root *::after { box-sizing: border-box; }
.am-top { position: sticky; top: 0; z-index: 1; background: hsl(var(--am-bg)); }
.am-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; padding: 12px 16px; border-bottom: 1px solid hsl(var(--am-border) / 0.6); }
.am-heading { min-width: 0; }
.am-title-row { display: flex; align-items: center; gap: 8px; }
.am-title-row svg { flex: none; width: 16px; height: 16px; color: hsl(var(--am-primary)); }
.am-header h2 { margin: 0; font-size: 14px; font-weight: 600; line-height: 20px; }
.am-header p { margin: 2px 0 0; color: hsl(var(--am-muted)); font-size: 12px; }
.am-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.am-toggle { display: inline-flex; align-items: center; gap: 6px; margin-right: 6px; color: hsl(var(--am-muted)); font-size: 12px; cursor: pointer; user-select: none; }
.am-toggle input { margin: 0; accent-color: hsl(var(--am-primary)); }
.am-btn {
  appearance: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 28px; padding: 0 10px;
  border: 1px solid hsl(var(--am-input)); background: hsl(var(--am-bg)); color: hsl(var(--am-text));
  border-radius: calc(var(--am-radius) - 2px); font: inherit; font-size: 12px; font-weight: 500; cursor: pointer; white-space: nowrap;
  transition: background-color var(--am-fast) var(--am-ease), color var(--am-fast) var(--am-ease), border-color var(--am-fast) var(--am-ease), box-shadow var(--am-fast) var(--am-ease), scale var(--am-fast) var(--am-spring);
}
.am-btn:hover { background: hsl(var(--am-hover)); }
.am-btn:focus-visible, .am-toggle input:focus-visible { outline: none; box-shadow: 0 0 0 1px hsl(var(--am-ring)); }
.am-btn:disabled { opacity: 0.5; cursor: default; }
.am-btn-icon { width: 28px; padding: 0; border-color: transparent; background: transparent; }
.am-btn-icon svg { width: 14px; height: 14px; }
.am-refreshing .am-btn-icon svg { animation: am-spin 0.8s linear infinite; }
.am-btn-danger { color: hsl(var(--am-danger)); }
.am-btn-confirm { background: hsl(var(--am-danger)); border-color: transparent; color: hsl(var(--am-on-danger)); }
.am-btn-confirm:hover { background: hsl(var(--am-danger) / 0.9); }
.am-summary {
  display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; padding: 8px 16px; font-size: 12px; color: hsl(var(--am-muted));
  border-bottom: 1px solid hsl(var(--am-border) / 0.6); background: linear-gradient(hsl(var(--am-subtle) / 0.2), hsl(var(--am-subtle) / 0.2)) hsl(var(--am-bg));
}
.am-stat b { color: hsl(var(--am-text)); font-weight: 600; margin-left: 4px; }
.am-stat-hot b { color: hsl(var(--am-warning)); }
.am-updated { margin-left: auto; }
.am-filters { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.am-filter {
  appearance: none; display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 8px; border: 1px solid transparent; border-radius: calc(var(--am-radius) - 4px);
  background: transparent; color: hsl(var(--am-muted)); font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap;
  transition: background-color var(--am-fast) var(--am-ease), color var(--am-fast) var(--am-ease), border-color var(--am-fast) var(--am-ease), scale var(--am-fast) var(--am-spring);
}
.am-filter:hover { background: hsl(var(--am-hover)); color: hsl(var(--am-text)); }
.am-filter[aria-pressed="true"] { background: hsl(var(--am-surface)); border-color: hsl(var(--am-border)); color: hsl(var(--am-text)); box-shadow: 0 1px 2px hsl(var(--shadow-color, 30 6% 15%) / 0.06); }
.am-filter:focus-visible { outline: none; box-shadow: 0 0 0 1px hsl(var(--am-ring)); }
.am-filter b { font-weight: 600; color: hsl(var(--am-text)); }
.am-filter .am-logo { width: 13px; height: 13px; }
.am-logo { flex: none; display: inline-block; width: 16px; height: 16px; }
.am-logo svg { display: block; width: 100%; height: 100%; }
.am-logo-codex { color: hsl(var(--am-text)); }
.am-logo-tile { fill: hsl(var(--am-text)); }
.am-logo-mark { stroke: hsl(var(--am-bg)); }
.am-banner { padding: 8px 16px; border-bottom: 1px solid hsl(var(--am-tone) / 0.2); background: linear-gradient(hsl(var(--am-tone) / 0.1), hsl(var(--am-tone) / 0.1)) hsl(var(--am-bg)); color: hsl(var(--am-tone)); }
.am-banner-error { --am-tone: var(--am-danger); }
.am-banner-ok { --am-tone: var(--am-success); }
.am-content { padding: 12px 16px 32px; }
.am-empty { text-align: center; padding: 48px 16px; color: hsl(var(--am-muted)); }
.am-empty strong { display: block; color: hsl(var(--am-text)); font-size: 14px; font-weight: 600; margin-bottom: 4px; }
.am-card { border: 1px solid hsl(var(--am-border)); border-radius: var(--am-radius); background: hsl(var(--am-surface)); padding: 12px 14px; margin-bottom: 12px; transition: border-color var(--am-base) var(--am-ease); }
.am-card-orphan { border-style: dashed; }
.am-card.am-status-background { border-left: 3px solid hsl(var(--am-warning)); }
.am-card.am-status-working { border-left: 3px solid hsl(var(--am-info)); }
.am-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.am-card-main { min-width: 0; }
.am-card-title { display: flex; align-items: center; gap: 8px; min-width: 0; flex-wrap: wrap; }
.am-name { font-weight: 600; font-size: 14px; overflow-wrap: anywhere; }
.am-badge {
  display: inline-flex; align-items: center; border-radius: calc(var(--am-radius) - 2px); padding: 0 6px; line-height: 18px; font-size: 11px; font-weight: 600; white-space: nowrap;
  border: 1px solid hsl(var(--am-tone) / 0.3); background: hsl(var(--am-tone) / 0.08); color: hsl(var(--am-tone));
}
.am-badge-working { --am-tone: var(--am-info); }
.am-badge-background { --am-tone: var(--am-warning); }
.am-badge-idle { border-color: hsl(var(--am-input)); background: hsl(var(--am-subtle)); color: hsl(var(--am-muted)); }
.am-meta { display: flex; flex-wrap: wrap; gap: 4px 12px; color: hsl(var(--am-muted)); margin-top: 4px; font-size: 12px; }
.am-meta .am-strong { color: hsl(var(--am-text)); }
.am-mono { font-family: var(--am-mono); font-size: 11.5px; }
.am-hint { color: hsl(var(--am-muted)); font-size: 12px; margin-top: 2px; }
.am-warn { color: hsl(var(--am-warning)); font-size: 12px; margin-top: 6px; }
.am-prompt { margin-top: 6px; color: hsl(var(--am-muted)); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.am-prompt b { color: hsl(var(--am-text)); font-weight: 500; margin-right: 6px; }
.am-section { margin-top: 10px; border-top: 1px solid hsl(var(--am-border)); padding-top: 8px; }
.am-section-title { font-size: 12px; font-weight: 500; color: hsl(var(--am-muted)); text-transform: uppercase; letter-spacing: 0.04em; display: flex; gap: 8px; align-items: baseline; }
.am-section-title span { text-transform: none; letter-spacing: 0; font-weight: 400; }
.am-list { list-style: none; margin: 6px 0 0; padding: 0; }
.am-item { display: flex; align-items: flex-start; gap: 8px; padding: 5px 0; }
.am-item + .am-item { border-top: 1px solid hsl(var(--am-border)); }
.am-item-body { min-width: 0; flex: 1; }
.am-line { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; }
.am-line + .am-line { margin-top: 1px; }
.am-desc { font-weight: 500; overflow-wrap: anywhere; }
.am-sub { color: hsl(var(--am-muted)); font-size: 12px; }
.am-activity { color: hsl(var(--am-text)); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
.am-activity code, .am-cmd { font-family: var(--am-mono); font-size: 11.5px; }
.am-cmd { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.am-tag { font-size: 10.5px; line-height: 16px; color: hsl(var(--am-muted)); border: 1px solid hsl(var(--am-border)); background: hsl(var(--am-bg)); border-radius: calc(var(--am-radius) - 4px); padding: 0 5px; white-space: nowrap; }
.am-tag-bg { color: hsl(var(--am-warning)); border-color: hsl(var(--am-warning) / 0.4); }
.am-tag-here { color: hsl(var(--am-primary)); border-color: hsl(var(--am-primary) / 0.4); }
.am-tag-risk { color: hsl(var(--am-danger)); border-color: hsl(var(--am-danger) / 0.4); }
.am-quiet { color: hsl(var(--am-warning)); }
.am-now { margin-top: 6px; flex-wrap: nowrap; }
.am-label { flex: none; font-size: 11px; color: hsl(var(--am-muted)); text-transform: uppercase; letter-spacing: 0.04em; }
.am-dot { flex: none; width: 6px; height: 6px; border-radius: 50%; margin: 7px 1px 0; background: hsl(var(--am-muted) / 0.5); }
.am-state-running > .am-dot, .am-dot-shell { background: hsl(var(--am-success)); box-shadow: 0 0 0 0 hsl(var(--am-success)); animation: am-pulse 1.8s ease-out infinite; }
.am-state-completed > .am-dot { background: hsl(var(--am-muted) / 0.5); }
.am-state-failed > .am-dot { background: hsl(var(--am-danger)); }
.am-state-interrupted > .am-dot, .am-state-killed > .am-dot, .am-state-stopped > .am-dot { background: hsl(var(--am-warning)); }
.am-state-done > .am-item-body > .am-line > .am-desc { color: hsl(var(--am-muted)); font-weight: 400; }
.am-children { border-left: 1px solid hsl(var(--am-border)); margin-left: 3px; padding-left: 12px; }
@keyframes am-pulse { 0% { box-shadow: 0 0 0 0 hsl(var(--am-success) / 0.45); } 70% { box-shadow: 0 0 0 5px hsl(var(--am-success) / 0); } 100% { box-shadow: 0 0 0 0 hsl(var(--am-success) / 0); } }
@keyframes am-spin { to { transform: rotate(360deg); } }
/* Only what is new since the last update animates: a card or row rises in, a notice drops in under the header. */
.am-enter { animation: am-rise var(--am-base) var(--am-ease) backwards; }
.am-banner.am-enter { animation: am-drop var(--am-base) var(--am-ease) backwards; }
@keyframes am-rise { from { opacity: 0; transform: translateY(6px); } }
@keyframes am-drop { from { opacity: 0; transform: translateY(-4px); } }
@media (prefers-reduced-motion: no-preference) {
  .am-btn:active:not(:disabled), .am-filter:active { scale: 0.97; }
}
@media (prefers-reduced-motion: reduce) {
  .am-state-running > .am-dot, .am-dot-shell, .am-refreshing .am-btn-icon svg, .am-enter, .am-banner.am-enter { animation: none; }
  .am-btn, .am-filter, .am-card { transition: none; }
}
@media (max-width: 520px) {
  .am-header, .am-summary, .am-banner { padding-left: 12px; padding-right: 12px; }
  .am-content { padding: 10px 12px 24px; }
  .am-card { padding: 10px 12px; }
  .am-updated { margin-left: 0; width: 100%; }
  .am-header p { display: none; }
}
`;

// Lucide icons, drawn inline so the tab makes no requests of its own. ACTIVITY_ICON matches icon.svg.
const ACTIVITY_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 20 9 4 6 12 2 12"/></svg>';
const REFRESH_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>';

// The agents' marks as CloudCLI shows them (src/shared/ui/*Logo.tsx in the host), drawn inline.
const LOGOS = {
  claude: '<svg viewBox="0 0 512 509.64" aria-hidden="true"><path fill="#D77655" d="M115.612 0h280.775C459.974 0 512 52.026 512 115.612v278.415c0 63.587-52.026 115.612-115.613 115.612H115.612C52.026 509.639 0 457.614 0 394.027V115.612C0 52.026 52.026 0 115.612 0z"/><path fill="#FAF9F5" d="M142.27 316.619l73.655-41.326 1.238-3.589-1.238-1.996-3.589-.001-12.31-.759-42.084-1.138-36.498-1.516-35.361-1.896-8.897-1.895-8.34-10.995.859-5.484 7.482-5.03 10.717.935 23.683 1.617 35.537 2.452 25.782 1.517 38.193 3.968h6.064l.86-2.451-2.073-1.517-1.618-1.517-36.776-24.922-39.81-26.338-20.852-15.166-11.273-7.683-5.687-7.204-2.451-15.721 10.237-11.273 13.75.935 3.513.936 13.928 10.716 29.749 23.027 38.848 28.612 5.687 4.727 2.275-1.617.278-1.138-2.553-4.271-21.13-38.193-22.546-38.848-10.035-16.101-2.654-9.655c-.935-3.968-1.617-7.304-1.617-11.374l11.652-15.823 6.445-2.073 15.545 2.073 6.547 5.687 9.655 22.092 15.646 34.78 24.265 47.291 7.103 14.028 3.791 12.992 1.416 3.968 2.449-.001v-2.275l1.997-26.641 3.69-32.707 3.589-42.084 1.239-11.854 5.863-14.206 11.652-7.683 9.099 4.348 7.482 10.716-1.036 6.926-4.449 28.915-8.72 45.294-5.687 30.331h3.313l3.792-3.791 15.342-20.372 25.782-32.227 11.374-12.789 13.27-14.129 8.517-6.724 16.1-.001 11.854 17.617-5.307 18.199-16.581 21.029-13.75 17.819-19.716 26.54-12.309 21.231 1.138 1.694 2.932-.278 44.536-9.479 24.062-4.347 28.714-4.928 12.992 6.066 1.416 6.167-5.106 12.613-30.71 7.583-36.018 7.204-53.636 12.689-.657.48.758.935 24.164 2.275 10.337.556h25.301l47.114 3.514 12.309 8.139 7.381 9.959-1.238 7.583-18.957 9.655-25.579-6.066-59.702-14.205-20.474-5.106-2.83-.001v1.694l17.061 16.682 31.266 28.233 39.152 36.397 1.997 8.999-5.03 7.102-5.307-.758-34.401-25.883-13.27-11.651-30.053-25.302-1.996-.001v2.654l6.926 10.136 36.574 54.975 1.895 16.859-2.653 5.485-9.479 3.311-10.414-1.895-21.408-30.054-22.092-33.844-17.819-30.331-2.173 1.238-10.515 113.261-4.929 5.788-11.374 4.348-9.478-7.204-5.03-11.652 5.03-23.027 6.066-30.052 4.928-23.886 4.449-29.674 2.654-9.858-.177-.657-2.173.278-22.37 30.71-34.021 45.977-26.919 28.815-6.445 2.553-11.173-5.789 1.037-10.337 6.243-9.2 37.257-47.392 22.47-29.371 14.508-16.961-.101-2.451h-.859l-98.954 64.251-17.618 2.275-7.583-7.103.936-11.652 3.589-3.791 29.749-20.474-.101.102.024.101z"/></svg>',
  codex: '<svg viewBox="100 100 520 520" aria-hidden="true"><path fill="currentColor" d="M304.246 294.611V249.028C304.246 245.189 305.687 242.309 309.044 240.392L400.692 187.612C413.167 180.415 428.042 177.058 443.394 177.058C500.971 177.058 537.44 221.682 537.44 269.182C537.44 272.54 537.44 276.379 536.959 280.218L441.954 224.558C436.197 221.201 430.437 221.201 424.68 224.558L304.246 294.611ZM518.245 472.145V363.224C518.245 356.505 515.364 351.707 509.608 348.349L389.174 278.296L428.519 255.743C431.877 253.826 434.757 253.826 438.115 255.743L529.762 308.523C556.154 323.879 573.905 356.505 573.905 388.171C573.905 424.636 552.315 458.225 518.245 472.141V472.145ZM275.937 376.182L236.592 353.152C233.235 351.235 231.794 348.354 231.794 344.515V238.956C231.794 187.617 271.139 148.749 324.4 148.749C344.555 148.749 363.264 155.468 379.102 167.463L284.578 222.164C278.822 225.521 275.942 230.319 275.942 237.039V376.186L275.937 376.182ZM360.626 425.122L304.246 393.455V326.283L360.626 294.616L417.002 326.283V393.455L360.626 425.122ZM396.852 570.989C376.698 570.989 357.989 564.27 342.151 552.276L436.674 497.574C442.431 494.217 445.311 489.419 445.311 482.699V343.552L485.138 366.582C488.495 368.499 489.936 371.379 489.936 375.219V480.778C489.936 532.117 450.109 570.985 396.852 570.985V570.989ZM283.134 463.99L191.486 411.211C165.094 395.854 147.343 363.229 147.343 331.562C147.343 294.616 169.415 261.509 203.48 247.593V356.991C203.48 363.71 206.361 368.508 212.117 371.866L332.074 441.437L292.729 463.99C289.372 465.907 286.491 465.907 283.134 463.99ZM277.859 542.68C223.639 542.68 183.813 501.895 183.813 451.514C183.813 447.675 184.294 443.836 184.771 439.997L279.295 494.698C285.051 498.056 290.812 498.056 296.568 494.698L417.002 425.127V470.71C417.002 474.549 415.562 477.429 412.204 479.346L320.557 532.126C308.081 539.323 293.206 542.68 277.854 542.68H277.859ZM396.852 599.776C454.911 599.776 503.37 558.513 514.41 503.812C568.149 489.896 602.696 439.515 602.696 388.176C602.696 354.587 588.303 321.962 562.392 298.45C564.791 288.373 566.231 278.296 566.231 268.224C566.231 199.611 510.571 148.267 446.274 148.267C433.322 148.267 420.846 150.184 408.37 154.505C386.775 133.392 357.026 119.958 324.4 119.958C266.342 119.958 217.883 161.22 206.843 215.921C153.104 229.837 118.557 280.218 118.557 331.557C118.557 365.146 132.95 397.771 158.861 421.283C156.462 431.36 155.022 441.437 155.022 451.51C155.022 520.123 210.682 571.466 274.978 571.466C287.931 571.466 300.407 569.549 312.883 565.228C334.473 586.341 364.222 599.776 396.852 599.776Z"/></svg>',
  antigravity: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="4" class="am-logo-tile"/><path d="M6.9 13.6 12 8.2l5.1 5.4M9 17.4h6" class="am-logo-mark" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

function logo(agent) {
  return `<span class="am-logo am-logo-${escapeHtml(agent)}">${LOGOS[agent] ?? LOGOS.claude}</span>`;
}

/** CloudCLI's language setting (or the browser's), matched to a STRINGS block. */
function detectLanguage() {
  let preferred = null;
  try {
    preferred = JSON.parse(localStorage.getItem('user-preferences') || 'null')?.userLanguage ?? null;
  } catch {
    // Not available; fall back to the browser language.
  }
  const wanted = String(preferred || navigator.language || 'en').toLowerCase();
  const codes = Object.keys(STRINGS);
  return (
    codes.find((code) => code.toLowerCase() === wanted) ||
    codes.find((code) => code.toLowerCase() === wanted.split('-')[0]) ||
    'en'
  );
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function clip(text, max) {
  const flat = String(text).replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

function duration(ms, t) {
  const u = t.units;
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return `${seconds}${u.s}`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}${u.m}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? `${hours}${u.h} ${minutes % 60}${u.m}` : `${hours}${u.h}`;
  const days = Math.floor(hours / 24);
  return hours % 24 ? `${days}${u.d} ${hours % 24}${u.h}` : `${days}${u.d}`;
}

function shortPath(file, home) {
  if (!file) return '';
  if (home && (file === home || file.startsWith(`${home}/`))) return `~${file.slice(home.length)}`;
  return file;
}

/** A path inside the session's folder relative to it, one under home with ~, anything else as is. */
function displayPath(text, cwd, home) {
  if (cwd && text.startsWith(`${cwd}/`)) return text.slice(cwd.length + 1);
  return shortPath(text, home);
}

// ---- stopping through CloudCLI --------------------------------------------------

// Host answers after which the tab signals the process instead: CloudCLI has nothing of its own to stop there.
const SIGNAL_INSTEAD = new Set(['not_running', 'not_found']);

/**
 * CloudCLI's running sessions (the host's `listRunningSessions()`) by the pid of each agent process CloudCLI started
 * for them: `pid → { sessionId, provider }`. Empty for a host without the listing.
 */
export function hostSessionsByPid(running) {
  const byPid = new Map();
  for (const entry of Array.isArray(running) ? running : []) {
    if (!entry || typeof entry.sessionId !== 'string' || typeof entry.provider !== 'string') continue;
    for (const pid of Array.isArray(entry.processIds) ? entry.processIds : []) {
      if (Number.isInteger(pid) && pid > 0) byPid.set(pid, { sessionId: entry.sessionId, provider: entry.provider });
    }
  }
  return byPid;
}

/**
 * The CloudCLI session a card belongs to, or null: a process CloudCLI lists for one of its sessions (any agent, agy
 * included), else Claude Code and Codex work CloudCLI started, with a session id.
 */
function cloudcliSession(proc, hostSessions = null) {
  if (!proc || proc.orphan) return null;
  const listed = proc.pid ? hostSessions?.get(proc.pid) : null;
  if (listed) return listed;
  if (proc.origin !== 'cloudcli' || !proc.sessionId) return null;
  return proc.agent === 'claude' || proc.agent === 'codex' ? { sessionId: proc.sessionId, provider: proc.agent } : null;
}

/**
 * Whether Stop on this card or shell goes through CloudCLI: the host offers the action (CloudCLI hosts that predate
 * it lack the function) and the item is a CloudCLI session's turn, or one of its background tasks. `hostSessions` is
 * `hostSessionsByPid` of the host's running sessions.
 */
export function stopsThroughHost(api, proc, shell = null, hostSessions = null) {
  if (!cloudcliSession(proc, hostSessions)) return false;
  if (shell) return Boolean(shell.taskId) && typeof api?.stopBackgroundTask === 'function';
  return typeof api?.stopSession === 'function';
}

/**
 * Stops a CloudCLI session's turn with the host's `stopSession`, or one of its background tasks with
 * `stopBackgroundTask`, so CloudCLI records a stop exactly as its own Stop button (or a task's stop) would, instead of
 * a process that died. Returns the host's result, or null when the tab should signal instead: the item is not a
 * CloudCLI session's, the host lacks the action, or CloudCLI has no such running turn or task.
 */
export async function stopThroughHost(api, proc, shell = null, hostSessions = null) {
  if (!stopsThroughHost(api, proc, shell, hostSessions)) return null;
  const { sessionId, provider } = cloudcliSession(proc, hostSessions);
  let result;
  try {
    result = shell
      ? await api.stopBackgroundTask(sessionId, shell.taskId, { provider })
      : await api.stopSession(sessionId, { provider });
  } catch {
    return null;
  }
  if (!result || typeof result !== 'object' || SIGNAL_INSTEAD.has(result.status)) return null;
  return result;
}

// ---- rendering ---------------------------------------------------------------

/** ` am-enter` for a card, row or notice that was not on screen at the last update, so only new things animate. */
function enter(view, key) {
  view.keys.add(key);
  return view.seen.has(key) ? '' : ' am-enter';
}

const trimSlash = (value) => String(value || '').replace(/[\\/]+$/, '');

/** In place of Stop for a process CloudCLI runs under: it is never offered. */
function protectedTag(view) {
  const { t } = view;
  return `<span class="am-tag" title="${escapeHtml(t.runsCloudcliHint)}">${escapeHtml(t.runsCloudcli)}</span>`;
}

/** Whether a card is for work CloudCLI did not start (and CloudCLI does not list as one of its sessions). */
function notFromCloudcli(view, proc) {
  return !proc.orphan && proc.origin !== 'cloudcli' && !cloudcliSession(proc, view.state.hostSessions);
}

function stopButton(view, kind, rawPid) {
  const { t, state } = view;
  const pid = Number(rawPid);
  const key = `${kind}:${pid}`;
  if (state.stopping.has(key)) return `<button type="button" class="am-btn" disabled data-focus-key="${key}">${escapeHtml(t.stopping)}</button>`;
  const confirming = state.confirm?.key === key;
  const cls = confirming ? 'am-btn am-btn-confirm' : 'am-btn am-btn-danger';
  const label = confirming ? t.confirmStop : t.stop;
  return `<button type="button" class="${cls}" data-action="stop" data-kind="${kind}" data-pid="${pid}" data-focus-key="${key}">${escapeHtml(label)}</button>`;
}

function activityText(view, activity, cwd) {
  const { t } = view;
  if (!activity) return '';
  if (activity.kind === 'thinking') return escapeHtml(t.thinking);
  if (activity.kind === 'responding') return escapeHtml(t.responding);
  if (activity.kind === 'tool' && activity.tools?.length) {
    const [first, ...rest] = activity.tools;
    const detail = first.detail ? ` <code>${escapeHtml(displayPath(first.detail, cwd, view.state.data?.home))}</code>` : '';
    const more = rest.length ? ` <span class="am-sub">${escapeHtml(t.moreTools(rest.length))}</span>` : '';
    return `${escapeHtml(first.name)}${detail}${more}`;
  }
  return '';
}

function agentItem(view, agent, children, shownIds, cwd) {
  const { t, now } = view;
  const running = agent.state === 'running';
  const tags = [];
  if (agent.nickname) tags.push(`<span class="am-tag">${escapeHtml(agent.nickname)}</span>`);
  if (agent.shape) {
    const cls = agent.shape === 'background' ? 'am-tag am-tag-bg' : 'am-tag';
    tags.push(`<span class="${cls}">${escapeHtml(t.shape[agent.shape] ?? agent.shape)}</span>`);
  }
  if (agent.phase) tags.push(`<span class="am-tag">${escapeHtml(agent.phase)}</span>`);
  // The default type adds nothing; name only the specialised ones.
  if (agent.agentType && agent.agentType !== 'general-purpose') tags.push(`<span class="am-tag">${escapeHtml(agent.agentType)}</span>`);
  if (agent.model) tags.push(`<span class="am-tag">${escapeHtml(agent.model)}</span>`);
  if (agent.parentId && !shownIds.has(agent.parentId) && agent.parentDescription) {
    tags.push(`<span class="am-sub">${escapeHtml(t.viaParent(clip(agent.parentDescription, 40)))}</span>`);
  }

  const timing = [`<span>${escapeHtml(t.started(duration(now - agent.startedAt, t)))}</span>`];
  let status;
  if (running) {
    const idle = now - agent.lastActivityAt;
    timing.push(
      idle > QUIET_AFTER_MS
        ? `<span class="am-quiet">${escapeHtml(t.quiet(duration(idle, t)))}</span>`
        : `<span>${escapeHtml(t.lastActivity(duration(idle, t)))}</span>`,
    );
    status = activityText(view, agent.activity, cwd);
  } else {
    const endedAt = agent.endedAt ?? agent.lastActivityAt;
    status = escapeHtml(t.state[agent.state] ?? agent.state);
    timing.push(`<span>${escapeHtml(t.ended(duration(now - endedAt, t)))}</span>`);
  }

  const stateClass = running ? 'am-state-running' : `am-state-done am-state-${escapeHtml(agent.state)}`;
  return `
    <li class="am-item ${stateClass}${enter(view, `agent:${agent.id}`)}">
      <span class="am-dot" title="${escapeHtml(t.state[agent.state] ?? agent.state)}"></span>
      <div class="am-item-body">
        <div class="am-line"><span class="am-desc">${escapeHtml(agent.description)}</span>${tags.join('')}</div>
        ${status ? `<div class="am-line"><span class="am-activity">${status}</span></div>` : ''}
        <div class="am-line am-sub">${timing.join('')}</div>
        ${children}
      </div>
    </li>`;
}

function agentTree(view, agents, cwd) {
  const shownIds = new Set(agents.map((agent) => agent.id));
  const descriptions = new Map(agents.map((agent) => [agent.id, agent.description]));
  const childrenOf = new Map();
  const roots = [];
  for (const agent of agents) {
    if (agent.parentId && shownIds.has(agent.parentId) && agent.parentId !== agent.id) {
      if (!childrenOf.has(agent.parentId)) childrenOf.set(agent.parentId, []);
      childrenOf.get(agent.parentId).push(agent);
    } else {
      roots.push(agent);
    }
  }
  const visited = new Set();
  const renderAgent = (agent) => {
    if (visited.has(agent.id)) return '';
    visited.add(agent.id);
    const kids = (childrenOf.get(agent.id) || []).map(renderAgent).join('');
    const children = kids ? `<ul class="am-list am-children">${kids}</ul>` : '';
    return agentItem(view, { ...agent, parentDescription: descriptions.get(agent.parentId) }, children, shownIds, cwd);
  };
  return roots.map(renderAgent).join('');
}

function workflowItem(view, run, cwd) {
  const { t, now } = view;
  const running = run.state === 'running';
  const timing = [`<span>${escapeHtml(t.started(duration(now - run.startedAt, t)))}</span>`];
  if (running) timing.push(`<span>${escapeHtml(t.lastActivity(duration(now - run.lastActivityAt, t)))}</span>`);
  else timing.push(`<span>${escapeHtml(t.state[run.state] ?? run.state)}</span>`, `<span>${escapeHtml(t.ended(duration(now - (run.endedAt ?? run.lastActivityAt), t)))}</span>`);
  const agents = run.agents.map((agent) => agentItem(view, agent, '', new Set(), cwd)).join('');
  const stateClass = running ? 'am-state-running' : `am-state-done am-state-${escapeHtml(run.state)}`;
  return `
    <li class="am-item ${stateClass}">
      <span class="am-dot" title="${escapeHtml(t.state[run.state] ?? run.state)}"></span>
      <div class="am-item-body">
        <div class="am-line"><span class="am-desc">${escapeHtml(run.name)}</span><span class="am-sub">${escapeHtml(t.workflowAgents(run.finishedCount, run.agentCount))}</span></div>
        <div class="am-line am-sub">${timing.join('')}</div>
        ${agents ? `<ul class="am-list am-children">${agents}</ul>` : ''}
      </div>
    </li>`;
}

function shellItem(view, proc, shell, agentNames) {
  const { t, now } = view;
  const owner = shell.agentId ? agentNames.get(shell.agentId) : null;
  let kind;
  if (shell.background === null) kind = `<span class="am-tag">${escapeHtml(shell.kind === 'process' ? t.shellProcess : t.shellCommand)}</span>`;
  else if (shell.background) kind = `<span class="am-tag am-tag-bg">${escapeHtml(t.shellBackground)}</span>`;
  else if (shell.agentId) kind = `<span class="am-tag">${escapeHtml(t.shellOfAgent(clip(owner || shell.agentId, 40)))}</span>`;
  else kind = `<span class="am-tag">${escapeHtml(t.shellForeground)}</span>`;
  const meta = [
    kind,
    shell.taskId ? `<span class="am-mono">${escapeHtml(t.task(shell.taskId))}</span>` : '',
    shell.execSession ? `<span class="am-mono">${escapeHtml(t.execSession(shell.execSession))}</span>` : '',
    shell.startedAt ? `<span>${escapeHtml(t.runningFor(duration(now - shell.startedAt, t)))}</span>` : '',
    `<span class="am-mono">PID ${Number(shell.pid)}</span>`,
  ].join('');
  const command = String(shell.command || '');
  const firstLine = command.split('\n').find((line) => line.trim()) || command;
  const confirming = view.state.confirm?.key === `shell:${shell.pid}`;
  const hostSessions = view.state.hostSessions;
  const baseHint = stopsThroughHost(view.api, proc, shell, hostSessions) ? t.stopTaskHint : t.stopShellHint;
  const hint = notFromCloudcli(view, proc) ? `${t.notFromCloudcliHint} ${baseHint}` : baseHint;
  return `
    <li class="am-item${enter(view, `shell:${shell.pid}`)}">
      <span class="am-dot am-dot-shell"></span>
      <div class="am-item-body">
        <div class="am-line"><code class="am-cmd" title="${escapeHtml(command)}">${escapeHtml(firstLine)}</code></div>
        <div class="am-line am-sub">${meta}</div>
        ${confirming ? `<div class="am-hint">${escapeHtml(hint)}</div>` : ''}
      </div>
      ${shell.protected ? protectedTag(view) : stopButton(view, 'shell', shell.pid)}
    </li>`;
}

/** "This chat" when the card is the session open in CloudCLI, "This project" when it works in the open project. */
function hereTag(view, proc) {
  const context = view.api.context ?? {};
  if (proc.sessionId && context.session?.id && context.session.id === proc.sessionId) return view.t.thisChat;
  if (proc.cwd && context.project?.path && trimSlash(context.project.path) === trimSlash(proc.cwd)) return view.t.thisProject;
  return null;
}

function processCard(view, proc, home) {
  const { t, now, state } = view;
  const agent = AGENTS.includes(proc.agent) ? proc.agent : 'claude';
  const agentName = t.agentName[agent];
  let title;
  if (proc.orphan) title = t.leftBehind(agentName);
  else title = proc.title || (proc.lastPrompt ? clip(proc.lastPrompt, 100) : null) || (agent === 'antigravity' ? t.agentTurn(agentName) : proc.sessionId ? t.untitled : t.unknownSession);
  const here = hereTag(view, proc);
  const meta = [
    `<span class="am-strong">${escapeHtml(agentName)}</span>`,
    proc.orphan ? '' : `<span>${escapeHtml(t.origin[proc.origin] ?? proc.origin)}</span>`,
    here ? `<span class="am-tag am-tag-here">${escapeHtml(here)}</span>` : '',
    proc.mode && t.mode[proc.mode] ? `<span class="am-tag">${escapeHtml(t.mode[proc.mode])}</span>` : '',
    proc.bypass ? `<span class="am-tag am-tag-risk">${escapeHtml(t.bypass)}</span>` : '',
    notFromCloudcli(view, proc) ? `<span class="am-tag am-tag-risk" title="${escapeHtml(t.notFromCloudcliHint)}">${escapeHtml(t.notFromCloudcli)}</span>` : '',
    proc.cwd ? `<span title="${escapeHtml(proc.cwd)}">${escapeHtml(shortPath(proc.cwd, home))}</span>` : '',
    proc.orphan && proc.sessionId ? `<span class="am-mono" title="${escapeHtml(proc.sessionId)}">${escapeHtml(t.sessionShort(proc.sessionId))}</span>` : '',
    proc.pid ? `<span class="am-mono">PID ${Number(proc.pid)}</span>` : '',
    proc.pid && proc.startedAt ? `<span>${escapeHtml(t.up(duration(now - proc.startedAt, t)))}</span>` : '',
    Number.isFinite(proc.cpu) ? `<span>CPU ${proc.cpu.toFixed(1)}%</span>` : '',
    Number.isFinite(proc.rssKb) ? `<span>${escapeHtml(t.memory(Math.round(proc.rssKb / 1024)))}</span>` : '',
    proc.model ? `<span class="am-tag">${escapeHtml(proc.model)}</span>` : '',
    proc.version ? `<span class="am-mono">v${escapeHtml(proc.version)}</span>` : '',
  ].join('');

  const agents = [...proc.agents, ...(state.showFinished ? proc.finishedAgents : [])];
  const hiddenFinished = state.showFinished ? proc.finishedCount - proc.finishedAgents.length : 0;
  const agentCounts = [`<span>${escapeHtml(t.runningCount(proc.agents.length))}</span>`];
  if (proc.finishedCount) agentCounts.push(`<span>${escapeHtml(t.finishedCount(proc.finishedCount))}</span>`);
  const agentSection =
    agents.length || proc.finishedCount
      ? `<div class="am-section">
          <div class="am-section-title">${escapeHtml(t.agents)} ${agentCounts.join('')}</div>
          ${agents.length ? `<ul class="am-list">${agentTree(view, agents, proc.cwd)}</ul>` : `<div class="am-hint">${escapeHtml(t.noRunningAgents)}</div>`}
          ${hiddenFinished > 0 ? `<div class="am-hint">${escapeHtml(t.moreFinished(hiddenFinished))}</div>` : ''}
        </div>`
      : '';

  const workflows = proc.workflows ?? [];
  const runningRuns = workflows.filter((run) => run.state === 'running');
  const hiddenRuns = state.showFinished ? (proc.finishedWorkflowCount ?? 0) - (workflows.length - runningRuns.length) : 0;
  const runCounts = [`<span>${escapeHtml(t.runningCount(runningRuns.length))}</span>`];
  if (proc.finishedWorkflowCount) runCounts.push(`<span>${escapeHtml(t.finishedCount(proc.finishedWorkflowCount))}</span>`);
  const workflowSection = workflows.length
    ? `<div class="am-section">
        <div class="am-section-title">${escapeHtml(t.workflows)} ${runCounts.join('')}</div>
        <ul class="am-list">${workflows.map((run) => workflowItem(view, run, proc.cwd)).join('')}</ul>
        ${hiddenRuns > 0 ? `<div class="am-hint">${escapeHtml(t.moreFinishedWorkflows(hiddenRuns))}</div>` : ''}
      </div>`
    : '';

  const agentNames = new Map([
    ...agents.map((item) => [item.id, item.nickname || item.description]),
    ...workflows.flatMap((run) => run.agents.map((item) => [item.id, item.description])),
  ]);
  const shellSection = proc.shells.length
    ? `<div class="am-section">
        <div class="am-section-title">${escapeHtml(agent === 'claude' ? t.shells : t.commands)} <span>${escapeHtml(t.runningCount(proc.shells.length))}</span></div>
        <ul class="am-list">${proc.shells.map((shell) => shellItem(view, proc, shell, agentNames)).join('')}</ul>
      </div>`
    : '';

  const turnActivity = proc.status === 'working' ? activityText(view, proc.turn.activity, proc.cwd) : '';
  const confirming = proc.pid && state.confirm?.key === `process:${proc.pid}`;
  const key = proc.pid ? `card:${agent}:${proc.pid}` : `card:${agent}:left:${proc.ownerPid}`;
  return `
    <section class="am-card am-status-${escapeHtml(proc.status)}${proc.orphan ? ' am-card-orphan' : ''}${enter(view, key)}" data-agent="${agent}">
      <div class="am-card-head">
        <div class="am-card-main">
          <div class="am-card-title">
            ${logo(agent)}
            <span class="am-badge am-badge-${escapeHtml(proc.status)}" title="${escapeHtml(t.statusHint[proc.status] ?? '')}">${escapeHtml(t.status[proc.status] ?? proc.status)}</span>
            <span class="am-name">${escapeHtml(title)}</span>
          </div>
          <div class="am-meta">${meta}</div>
        </div>
        ${proc.pid ? (proc.protected ? protectedTag(view) : stopButton(view, 'process', proc.pid)) : ''}
      </div>
      ${proc.orphan ? `<div class="am-hint">${escapeHtml(t.leftBehindHint(proc.ownerPid))}</div>` : ''}
      ${confirming ? `<div class="am-hint">${escapeHtml(`${notFromCloudcli(view, proc) ? `${t.notFromCloudcliHint} ` : ''}${proc.status === 'working' && stopsThroughHost(view.api, proc, null, state.hostSessions) ? t.stopTurnHint : t.stopHint[agent] ?? t.stopProcessHint}`)}</div>` : ''}
      ${turnActivity ? `<div class="am-line am-now"><span class="am-label">${escapeHtml(t.now)}</span><span class="am-activity">${turnActivity}</span></div>` : ''}
      ${proc.lastPrompt && (proc.title || proc.orphan) ? `<div class="am-prompt" title="${escapeHtml(proc.lastPrompt)}"><b>${escapeHtml(t.lastPrompt)}</b>${escapeHtml(clip(proc.lastPrompt, 300))}</div>` : ''}
      ${proc.sessionId && !proc.transcriptFound ? `<div class="am-warn">${escapeHtml(t.noTranscript)}</div>` : ''}
      ${agentSection}
      ${workflowSection}
      ${shellSection}
    </section>`;
}

/** All / Claude / Codex / Antigravity, each with its number of cards; agents with none are left out. */
function agentFilters(view, processes) {
  const { t, state } = view;
  const counts = {};
  for (const proc of processes) counts[proc.agent ?? 'claude'] = (counts[proc.agent ?? 'claude'] ?? 0) + 1;
  const present = AGENTS.filter((agent) => counts[agent] > 0 || state.filter === agent);
  if (present.length < 2 && state.filter === 'all') return '';
  const button = (value, label, count) =>
    `<button type="button" class="am-filter" data-action="filter" data-agent="${value}" data-focus-key="filter:${value}" aria-pressed="${state.filter === value}">${label}<b>${count}</b></button>`;
  return `<span class="am-filters" role="group" aria-label="${escapeHtml(t.filterLabel)}">${[
    button('all', escapeHtml(t.filterAll), processes.length),
    ...present.map((agent) => button(agent, `${logo(agent)}${escapeHtml(t.agentName[agent])}`, counts[agent] ?? 0)),
  ].join('')}</span>`;
}

function render(view) {
  if (view.disposed) return;
  view.lang = detectLanguage();
  view.t = STRINGS[view.lang];
  view.now = Date.now();
  view.keys = new Set();
  const { t, state } = view;
  const data = state.data;

  // The host passes its theme in the context and also marks <html> with "dark".
  const theme = view.api.context?.theme ?? (document.documentElement.classList.contains('dark') ? 'dark' : 'light');
  view.root.classList.toggle('am-dark', theme === 'dark');

  const top = [];
  top.push(`
    <header class="am-header">
      <div class="am-heading">
        <div class="am-title-row">${ACTIVITY_ICON}<h2>${escapeHtml(t.title)}</h2></div>
        <p>${escapeHtml(t.subtitle)}</p>
      </div>
      <div class="am-actions">
        <label class="am-toggle"><input type="checkbox" data-action="toggle-finished" data-focus-key="toggle-finished" ${state.showFinished ? 'checked' : ''}>${escapeHtml(t.showFinished)}</label>
        <button type="button" class="am-btn am-btn-icon" data-action="refresh" data-focus-key="refresh" title="${escapeHtml(t.refresh)}" aria-label="${escapeHtml(t.refresh)}">${REFRESH_ICON}</button>
      </div>
    </header>`);

  if (data?.supported) {
    const s = data.summary;
    top.push(`
      <div class="am-summary">
        <span class="am-stat">${escapeHtml(t.chipProcesses)}<b>${s.processes}</b></span>
        <span class="am-stat ${s.background ? 'am-stat-hot' : ''}">${escapeHtml(t.chipBackground)}<b>${s.background}</b></span>
        <span class="am-stat">${escapeHtml(t.chipAgents)}<b>${s.runningAgents}</b></span>
        ${s.workflows ? `<span class="am-stat">${escapeHtml(t.chipWorkflows)}<b>${s.workflows}</b></span>` : ''}
        <span class="am-stat">${escapeHtml(t.chipShells)}<b>${s.shells}</b></span>
        ${agentFilters(view, data.processes)}
        ${state.fetchedAt ? `<span class="am-updated">${escapeHtml(t.updated(duration(view.now - state.fetchedAt, t)))}</span>` : ''}
      </div>`);
  }

  if (state.notice) {
    top.push(`<div class="am-banner am-banner-${state.notice.type}${enter(view, `notice:${state.notice.id}`)}" role="status">${escapeHtml(state.notice.text)}</div>`);
  }
  if (state.error) {
    top.push(`<div class="am-banner am-banner-error${enter(view, 'error')}" role="alert">${escapeHtml(t.loadFailed(state.error))}</div>`);
  }

  const parts = [];
  if (!data) {
    if (!state.error) parts.push(`<div class="am-empty">${escapeHtml(t.loading)}</div>`);
  } else if (!data.supported) {
    parts.push(`<div class="am-empty"><strong>${escapeHtml(t.unsupported)}</strong></div>`);
  } else {
    const shown = data.processes.filter((proc) => state.filter === 'all' || (proc.agent ?? 'claude') === state.filter);
    if (shown.length) for (const proc of shown) parts.push(processCard(view, proc, data.home));
    else if (data.processes.length) parts.push(`<div class="am-empty"><strong>${escapeHtml(t.emptyFiltered(t.agentName[state.filter] ?? state.filter))}</strong></div>`);
    else parts.push(`<div class="am-empty"><strong>${escapeHtml(t.empty)}</strong>${escapeHtml(t.emptyHint)}</div>`);
  }

  const html = `<div class="am-top">${top.join('')}</div><div class="am-content">${parts.join('')}</div>`;
  // Only things missing from this render may animate next time they appear.
  view.seen = view.keys;
  if (html !== view.lastHtml) {
    // The list is redrawn as a whole; keep keyboard focus on the same control.
    const focused = view.root.contains(document.activeElement) ? document.activeElement?.dataset?.focusKey : null;
    view.body.innerHTML = html;
    view.lastHtml = html;
    if (focused) {
      const again = [...view.body.querySelectorAll('[data-focus-key]')].find((element) => element.dataset.focusKey === focused);
      again?.focus({ preventScroll: true });
    }
  }
}

// ---- data and actions ----------------------------------------------------------

async function refresh(view) {
  if (view.disposed) return;
  if (view.inflight) {
    view.refreshAgain = true;
    return view.inflight;
  }
  view.inflight = (async () => {
    try {
      // Which CloudCLI session each agent process belongs to (hosts without the listing: none).
      const running = typeof view.api.listRunningSessions === 'function'
        ? view.api.listRunningSessions().catch(() => [])
        : Promise.resolve([]);
      const data = await view.api.rpc('GET', `/status?finished=${view.state.showFinished ? 1 : 0}`);
      if (data?.error) throw new Error(data.error);
      view.state.hostSessions = hostSessionsByPid(await running);
      view.state.data = data;
      view.state.error = null;
      view.state.fetchedAt = Date.now();
    } catch (error) {
      view.state.error = error?.message || String(error);
    }
    render(view);
  })();
  try {
    await view.inflight;
  } finally {
    view.inflight = null;
  }
  if (view.refreshAgain) {
    view.refreshAgain = false;
    await refresh(view);
  }
}

function schedule(view) {
  clearTimeout(view.timer);
  if (view.disposed) return;
  view.timer = setTimeout(async () => {
    if (!document.hidden) await refresh(view);
    schedule(view);
  }, POLL_MS);
}

function showNotice(view, type, text) {
  clearTimeout(view.noticeTimer);
  view.state.notice = { type, text };
  view.state.notice.id = (view.noticeCount = (view.noticeCount ?? 0) + 1);
  view.noticeTimer = setTimeout(() => {
    view.state.notice = null;
    render(view);
  }, NOTICE_MS);
}

/** The card (and, for a shell, the shell) a Stop button belongs to, from the last snapshot. */
function findStopTarget(data, kind, pid) {
  for (const proc of data?.processes ?? []) {
    if (kind === 'process' && proc.pid === pid) return { proc, shell: null };
    const shell = kind === 'shell' ? proc.shells?.find((item) => item.pid === pid) : null;
    if (shell) return { proc, shell };
  }
  return { proc: null, shell: null };
}

async function onStop(view, kind, pid) {
  const { state } = view;
  const key = `${kind}:${pid}`;
  if (state.stopping.has(key)) return;
  if (state.confirm?.key !== key) {
    state.confirm = { key };
    clearTimeout(view.confirmTimer);
    view.confirmTimer = setTimeout(() => {
      if (state.confirm?.key === key) {
        state.confirm = null;
        render(view);
      }
    }, CONFIRM_MS);
    render(view);
    return;
  }
  state.confirm = null;
  clearTimeout(view.confirmTimer);
  state.stopping.add(key);
  render(view);
  try {
    // A CloudCLI session's turn or task stops the way CloudCLI's own Stop does; anything else is signalled.
    const { proc, shell } = findStopTarget(state.data, kind, pid);
    // A process CloudCLI runs under is never signalled, even from a stale view.
    if ((shell ?? proc)?.protected) throw new Error(view.t.runsCloudcliHint);
    const hosted = await stopThroughHost(view.api, proc, shell, state.hostSessions);
    if (hosted) {
      if (hosted.ok) showNotice(view, 'ok', shell ? view.t.stoppedTask(shell.taskId) : view.t.stoppedTurn);
      else showNotice(view, 'error', view.t.stopFailed(hosted.error || hosted.status || 'unknown error'));
    } else {
      const result = await view.api.rpc('POST', '/stop', { kind, pid });
      if (result?.ok) showNotice(view, 'ok', result.signal === 'SIGKILL' ? view.t.killed(pid) : view.t.stopped(pid));
      else showNotice(view, 'error', view.t.stopFailed(result?.error || 'unknown error'));
    }
  } catch (error) {
    showNotice(view, 'error', view.t.stopFailed(error?.message || String(error)));
  } finally {
    state.stopping.delete(key);
  }
  await refresh(view);
}

// ---- plugin entry points -------------------------------------------------------

const views = new WeakMap();

export function mount(container, api) {
  unmount(container);

  const style = document.createElement('style');
  style.textContent = STYLE;
  const root = document.createElement('div');
  root.className = 'am-root';
  const body = document.createElement('div');
  root.appendChild(body);
  container.replaceChildren(style, root);

  let showFinished = false;
  let filter = 'all';
  try {
    showFinished = localStorage.getItem(FINISHED_KEY) === '1';
    const saved = localStorage.getItem(FILTER_KEY);
    if (AGENTS.includes(saved)) filter = saved;
  } catch {
    // Storage unavailable; keep the defaults.
  }

  const view = {
    api,
    root,
    body,
    disposed: false,
    lastHtml: '',
    seen: new Set(),
    keys: new Set(),
    state: { data: null, hostSessions: new Map(), error: null, fetchedAt: null, showFinished, filter, confirm: null, stopping: new Set(), notice: null },
  };

  view.onClick = (event) => {
    const target = event.target.closest('[data-action]');
    if (!target || !root.contains(target)) return;
    if (target.dataset.action === 'refresh') {
      root.classList.add('am-refreshing');
      refresh(view).finally(() => root.classList.remove('am-refreshing'));
    }
    else if (target.dataset.action === 'stop') onStop(view, target.dataset.kind, Number(target.dataset.pid));
    else if (target.dataset.action === 'filter') {
      const value = target.dataset.agent;
      view.state.filter = view.state.filter === value && value !== 'all' ? 'all' : value;
      try {
        localStorage.setItem(FILTER_KEY, view.state.filter);
      } catch {
        // Storage unavailable; the choice lasts for this view only.
      }
      render(view);
    }
  };
  view.onChange = (event) => {
    if (event.target.dataset?.action !== 'toggle-finished') return;
    view.state.showFinished = event.target.checked;
    try {
      localStorage.setItem(FINISHED_KEY, view.state.showFinished ? '1' : '0');
    } catch {
      // Storage unavailable; the choice lasts for this view only.
    }
    refresh(view);
  };
  view.onVisibility = () => {
    if (!document.hidden) refresh(view);
  };
  root.addEventListener('click', view.onClick);
  root.addEventListener('change', view.onChange);
  document.addEventListener('visibilitychange', view.onVisibility);
  view.offContext = api.onContextChange?.(() => render(view));

  views.set(container, view);
  render(view);
  refresh(view);
  schedule(view);
}

export function unmount(container) {
  const view = views.get(container);
  if (!view) return;
  view.disposed = true;
  clearTimeout(view.timer);
  clearTimeout(view.noticeTimer);
  clearTimeout(view.confirmTimer);
  view.root.removeEventListener('click', view.onClick);
  view.root.removeEventListener('change', view.onChange);
  document.removeEventListener('visibilitychange', view.onVisibility);
  view.offContext?.();
  container.replaceChildren();
  views.delete(container);
}
