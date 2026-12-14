<div align="center">
  <h1>Agent Monitor</h1>
  <p>See what your Claude Code, Codex and Antigravity sessions are still doing after the chat says they are done.<br>
  A tab plugin for <a href="https://github.com/siteboon/claudecodeui">CloudCLI UI</a>.</p>
  <p>
    <a href="https://github.com/notetook/cloudcli-plugin-agent-monitor/actions/workflows/test.yml"><img alt="Tests" src="https://github.com/notetook/cloudcli-plugin-agent-monitor/actions/workflows/test.yml/badge.svg"></a>
    <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
    <a href="#requirements"><img alt="CloudCLI 1.25 or newer" src="https://img.shields.io/badge/CloudCLI-1.25%2B-0066FF.svg"></a>
  </p>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/monitor-dark.png">
  <img alt="The Agent Monitor tab in CloudCLI: a session whose turn has ended still runs two subagents, a test run and a dev server" src="docs/monitor-light.png">
</picture>

## Why

CloudCLI marks a chat as finished as soon as Claude's turn ends. If that turn started background work, such as a subagent running in the background, a background Bash command or a Monitor tool call, the Claude process keeps going: CloudCLI 1.37.2 and later hold it open until the work reports back, or until it has been silent for 30 minutes. Nothing in the chat shows that this is happening. Here the chat lists both agents as done and Claude has said its last word:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/chat-dark.png">
  <img alt="The same session in CloudCLI's chat: both agents are marked done and the turn is over" src="docs/chat-light.png">
</picture>

At that very moment, the screenshot at the top shows the retry audit, a check it started, its test run and the dev server all still running.

A process list can tell you that a Claude process is still alive. Agent Monitor also looks inside it: which subagents are still working, what tool each one is calling, which shell commands are running, and whether the turn has actually ended. You can stop a process or a single shell from the same tab.

The screenshots show a staged demo in a real CloudCLI 1.37.3; [dev/demo](dev/demo) has everything to run it yourself. They predate Codex and Antigravity support.

## Features

- **The three agents CloudCLI runs**: Claude Code, OpenAI Codex and Google Antigravity, each with CloudCLI's own name and logo for it. Filter the list by agent when more than one is running.
- **Every running Claude Code process**, whether CloudCLI started it or it runs in a terminal or an IDE, with its session title, project, PID, uptime, CPU and memory.
- **Codex processes** (`codex app-server`, which CloudCLI starts for each turn, as well as `codex exec` and the terminal UI) with their thread's project, last prompt, model and Codex version, the tool call the turn is waiting on, its sub-agents, and the commands it runs, marked as background command sessions or as the call a thread is waiting on.
- **Antigravity turns** (`agy acp`, one per turn in CloudCLI) with their project, whether permissions are bypassed, and the commands and processes agy started.
- **Commands left running** when a Codex or Antigravity process exited without them, under the session they came from, so you can still stop them.
- **"This chat" and "This project"** tags on the cards that belong to the session or project open in CloudCLI.
- **A clear status** for each one: *Working* while a turn is in progress, *Background* when the turn has ended but agents, workflows or shells are still running, *Idle* when nothing is running.
- **Subagents**, nested under the agent that started them, with their current tool call, start time and last activity. Finished agents are one checkbox away.
- **Workflows** started with the Workflow tool, with how many of their agents have finished and the agents still running, each with its label, phase and current tool call.
- **Shells** that Bash tool calls are running, marked as background work or as the tool call a thread is waiting on.
- **Stop buttons** for a process or a single shell or command, with a second click to confirm.
- Refreshes every 4 seconds while the tab is visible. Follows CloudCLI's light or dark theme, using the host's colour variables, fonts, corner radius and motion curves and durations, and its language setting (English and Korean so far; other languages show English). Only new cards and rows animate in, and nothing animates when the system asks for reduced motion. Keyboard focus stays on the same button across refreshes.
- No dependencies, no build step, and nothing leaves your machine.

## Install

In CloudCLI, open **Settings > Plugins**, paste this URL and click **Install**:

```
https://github.com/notetook/cloudcli-plugin-agent-monitor
```

The **Agents** tab appears once the install finishes. Use **Pull latest from git** on the same page to update it, and **Uninstall plugin** to remove it.

To install by hand instead, clone the repository into CloudCLI's plugin folder and reload CloudCLI in the browser:

```bash
git clone https://github.com/notetook/cloudcli-plugin-agent-monitor.git ~/.claude-code-ui/plugins/cloudcli-plugin-agent-monitor
```

## Requirements

- **CloudCLI UI 1.25 or newer**, the first release with plugin backends. The plugin is most useful from 1.37.2, which keeps Claude processes open while their background work runs. Stopping a CloudCLI turn as a clean stop needs a CloudCLI whose plugin API offers `stopSession` and `stopBackgroundTask` (the [ango-dev fork](https://github.com/ango-dev/claudecodeui) after 1.37.13); on older versions the tab signals the process instead.
- **Claude Code** with subagent transcripts under `<session>/subagents/`. The transcript format is not documented; Agent Monitor was checked against 2.1.280.
- **Codex** 0.177 or newer for thread details. Its rollout format is not documented; Agent Monitor was checked against a real `codex app-server` 0.177.4. Thread details need `/proc` (Linux) or `lsof` (macOS) to see which rollout files Codex has open; without them, Codex processes and their commands are still listed.
- **Antigravity** (`agy`): processes and commands only. agy keeps its conversations to itself, so the tab shows the project a turn works in but not its session or prompt.
- **Node.js 22 or newer**, which CloudCLI already requires.
- **macOS or Linux** with `ps`. Minimal Linux images may need the `procps` package. Windows is not supported.

Tested with CloudCLI UI 1.37.3 and Claude Code 2.1.280 on macOS 26.3 (Node.js 22.22), and in Debian 12 containers on arm64 with Node.js 22 and 24, including CloudCLI 1.37.3 running there. Codex and Antigravity support was tested in a CloudCLI 1.37.13 build on Linux (Node.js 22.23) with a real `codex app-server` 0.177.4 against a stand-in model, and with a stand-in `agy` started through CloudCLI's own Antigravity code, since the real agy needs a Google sign-in. Stopping through CloudCLI was tested in a CloudCLI 1.37.13 build with `stopSession`, against the same `codex app-server` and stand-in model: the chat showed *Turn interrupted*, the same frames and row as its own Stop button.

## Reading the tab

| You see | It means |
| --- | --- |
| **Working** | A turn is in progress: the agent is generating, or waiting on a tool call. An `agy acp` process is always *Working*, because CloudCLI starts one per turn. |
| **Background** | The turn has ended, but subagents, workflows or shells are still running. This is the case CloudCLI does not show. |
| **Idle** | The process is alive but nothing Agent Monitor can see runs in it. A terminal session waiting for input looks like this, and so does a CloudCLI process kept open for a scheduled wake-up. |
| *quiet for 12m* | A running agent has written nothing for that long (shown after 5 minutes). It may be waiting on a long command, or it may be stuck. |
| *current tool call* | A shell whose command a thread is waiting on. *tool call of X* means agent X is waiting on it. |
| *background* (shell) | A shell started in the background, such as a dev server or a long test run. For Codex, *session 92268* names the command session Codex keeps it in. |
| *command* / *process* (Antigravity) | Something agy started: a command (a shell, or a process leading its own session) or another process, such as a helper of agy's. |
| **Left running by Codex** | The Codex or Antigravity process has exited, but commands it started are still running. Stop them here. |

Agents end as *Completed*, *Failed* (an API error), *Interrupted* or *Stopped*. Turn on **Show finished agents** to list the ones that ended while the current process was running (up to 20 per process), along with finished workflows and the finished agents of running ones.

When CloudCLI runs a new turn while an older process is still finishing background work, both processes are listed, each with its own agents and shells.

## Stopping things

**Through CloudCLI.** When a card is a turn CloudCLI started (Claude Code or Codex, tagged *cloudcli*), **Stop** asks CloudCLI to stop it with the host's `stopSession` action, the same stop as the chat's own Stop button: the chat shows the turn as stopped, not as an error, and CloudCLI handles its queue and notifications as it does for its Stop button. **Stop** on a shell that is one of that session's background tasks (it shows a *task* id) uses the host's `stopBackgroundTask`, the chat's stop for a task. Antigravity turns stop the same way on a CloudCLI whose plugin API also offers `listRunningSessions()`: CloudCLI names the session each `agy acp` (and `codex app-server`) process it started belongs to, by pid, since agy does not share its session id. The tab falls back to the signals below when CloudCLI has no such turn or task running (for example a process held open for background work after its turn ended), when the work was started outside CloudCLI (a terminal or an IDE), for Antigravity on CloudCLI versions without `listRunningSessions()`, and on CloudCLI versions without these actions. If CloudCLI refuses (the session belongs to another signed-in user) or the stop fails, the tab says so and sends no signal.

**Stop** on a process sends `SIGTERM` to that Claude process, then `SIGKILL` if it is still running 5 seconds later, and then stops any tool shells it left behind. Its background agents end with it. If CloudCLI started the process, CloudCLI may show an error in that chat, because from its side the Claude process died.

**Stop** on a shell signals the shell's whole process group, so the command and everything it started end together. Claude sees the command fail.

**Stop** on a Codex process sends it `SIGTERM`. Codex then records the turn as interrupted, stops the commands it runs and exits; CloudCLI's chat sees the turn end with an error. Anything below it that is still running afterwards is stopped too, and `SIGKILL` follows after 5 seconds.

**Stop** on an Antigravity turn signals agy's process group, the way CloudCLI stops agy itself, so agy and what it started end together. CloudCLI's chat sees agy exit before it answered.

**Stop** on a Codex or Antigravity command stops that command and what it started, and leaves the agent running: a command that leads its own process group is signalled as a group, anything else one process at a time.

Without `stopSession` and `stopBackgroundTask` (older CloudCLI versions), the tab signals every process, including the ones CloudCLI started.

All of these ask for a second click. Before sending any signal, the backend checks the target against a fresh process list: only Claude Code, Codex and Antigravity processes, the Bash shells Claude owns, commands running below Codex or Antigravity, and commands the tab saw such a process leave behind can be stopped. A left-behind command must still have the pid and start time it had, so a reused pid is never signalled. The plugin's own backend, CloudCLI's server and every process above it (for example a Claude Code session in a terminal that started the server) are never signalled: their cards show *Runs CloudCLI* instead of **Stop**. A card for work CloudCLI did not start is tagged *Not started by CloudCLI*, and its confirmation says that stopping it ends work outside CloudCLI.

## How it works

```mermaid
flowchart LR
  tab["Agent Monitor tab<br/>ui/index.js"] -- "api.rpc through CloudCLI" --> backend["Plugin backend<br/>server/index.js"]
  backend -- "ps, lsof or /proc" --> procs["Claude Code, Codex and agy<br/>processes and their commands"]
  backend -- "reads" --> files["~/.claude/sessions<br/>~/.claude/projects<br/>Codex rollouts"]
  backend -. "SIGTERM on Stop" .-> procs
  tab -. "stopSession / stopBackgroundTask<br/>for CloudCLI's own turns" .-> host["CloudCLI<br/>(as its Stop button)"]
```

| What | Where it comes from |
| --- | --- |
| Claude Code processes and their shells | `ps`, plus `lsof` on macOS or `/proc` on Linux |
| Session id, project and entry point | `~/.claude/sessions/<pid>.json`, which Claude Code writes for each running process |
| Session title, last prompt and turn state | the session transcript, `~/.claude/projects/<project>/<session>.jsonl` |
| Subagents | `<session>/subagents/agent-<id>.jsonl` and `agent-<id>.meta.json` |
| Workflows and their agents | `<session>/subagents/workflows/<run>/`, with an `agent-<id>.jsonl` per agent and the run's `journal.jsonl`; the name from `<session>/workflows/<run>.json` or the script in `<session>/workflows/scripts/` |
| Background agents that have finished | the task notifications Claude Code records in the transcripts |
| Codex processes and their commands | `ps`: `codex app-server`, `codex exec` or `codex`, and the processes below it. A command leads a session of its own; Codex's MCP servers stay in Codex's session and are left out |
| Codex threads | the rollout files the Codex process has open, `$CODEX_HOME/sessions/…/rollout-<time>-<thread>.jsonl`: `session_meta` (thread id, project, `originator`, version, and for a sub-agent its parent and nickname), turn events, pending tool calls, and the command sessions still running |
| Antigravity turns | `ps`: `agy acp` and what it started, and agy's working directory, which CloudCLI sets to the project |

- An agent counts as finished when its transcript ends with a final answer, an API error or an interruption, or when Claude Code has queued a task notification for it and the agent has written nothing since. Only entries that Claude Code writes for notifications count, so notification text quoted inside a conversation is never mistaken for one.
- A workflow agent counts as finished when the run's journal records its result or failure, or when its transcript ends. A workflow is running while any of its agents is, and between phases until its task notification arrives or it has been quiet for a minute.
- CloudCLI runs each turn in a new Claude process. An agent belongs to the newest process that was already running when the agent started, and nested agents follow their root agent.
- A shell counts as a tool call when its command matches a Bash call that the main thread or an agent is still waiting on. Any other shell is background work.
- A Codex command matches the call it came from when the commands agree (a shell that runs one command in its own place drops a trailing comment, so a prefix also matches). Commands still waiting on a call are tool calls; commands whose call has returned with a running session are background work.
- Commands of a Codex or Antigravity process, and what they started, are remembered while the process runs. If the process exits and one of them keeps running with the same pid and start time, it is shown as left behind until it ends.
- Transcripts are read incrementally. The first look at a large transcript reads it once; later refreshes read only what was appended. On macOS with a 25 MB transcript, the first refresh took about 120 ms and later ones about 40 ms.

## Privacy and security

- The backend reads `~/.claude`, the Codex rollout files Codex processes have open, and process information. It never writes to them, makes no network requests and collects no telemetry.
- The tab shows session titles, last prompts, agent descriptions and running commands. Keep that in mind when you share your screen.
- The backend listens on `127.0.0.1` only. Like every CloudCLI plugin backend, it has no authentication of its own, so other programs on the same machine can reach it.
- Stop requests are checked against a fresh process list, and only agent processes and the commands they run (or left behind) can be signalled.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Troubleshooting

**The tab does not appear.** Reload CloudCLI in the browser, then check that Agent Monitor (listed as **Agents**) is enabled in **Settings > Plugins**.

**"Could not load status".** The text after the colon comes from the backend. If the backend does not start at all, CloudCLI's server log has the reason in lines starting with `[Plugins]` or `[Plugin:agent-monitor]`.

**A Claude session is running but not listed, or listed without its title.** Agent Monitor sees processes on the machine that runs CloudCLI and reads session details from your own `~/.claude`. Sessions in containers or on other hosts are not visible, and sessions of other users appear without their details. If you set `CLAUDE_CONFIG_DIR`, note that CloudCLI does not pass it to plugins, so the plugin reads `~/.claude`.

**An agent shows the wrong state.** Claude Code's transcript format can change between versions. Please [open an issue](https://github.com/notetook/cloudcli-plugin-agent-monitor/issues/new?template=bug_report.yml) with your Claude Code version and, if you can, the last few lines of that agent's transcript with anything private removed.

## Limitations

- Claude Code, Codex and Antigravity. Cursor and OpenCode, which CloudCLI has turned off, are not shown.
- Antigravity shows processes only: no session, prompt or tool calls, and no `background_commands_update` list, which agy sends to CloudCLI over its private connection. Commands are told apart only by being agy's direct children.
- Codex sub-agents run inside the Codex process and cannot be stopped on their own; stop their commands, or the whole process.
- Stopping by signal ends a CloudCLI turn as an error rather than as a stopped turn. This now happens only where the tab cannot stop through CloudCLI: Antigravity turns on CloudCLI versions without `listRunningSessions()`, CloudCLI versions without `stopSession`, and Claude processes kept open for background work after their turn (stop their background shells one at a time through CloudCLI, or the whole process by signal).
- States are read from transcripts and can lag a refresh behind. An agent that stops without leaving a trace, for example because its process was killed, disappears once its process is gone; while the process lives, a long silence shows as *quiet* rather than as finished.
- Finished agents are listed only for processes that are still running.

## Development

```bash
npm test               # unit and integration tests (node:test)
npm run preview        # the tab with live data at http://127.0.0.1:4173/ (Stop really stops)
npm run preview:mock   # the tab with sample data
```

Add `?theme=dark` or `?lang=ko` to the preview URL to check the other theme or language.

To see the plugin in a real CloudCLI on Linux without touching your own, run the Docker demo described in [dev/demo](dev/demo/README.md):

```bash
docker build -t agent-monitor-demo dev/demo
docker run --rm --init -p 127.0.0.1:3101:3001 -v "$PWD":/plugin-src:ro agent-monitor-demo
```

```
server/
  index.js        HTTP server that CloudCLI starts and proxies RPC calls to
  collect.js      builds the status snapshot
  processes.js    finds Claude Code, Codex and Antigravity processes and their commands
  transcripts.js  reads Claude Code session and subagent transcripts
  codex.js        reads Codex rollouts incrementally
  agents.js       Codex and Antigravity cards, and commands left behind
  kill.js         stops a process or a command, escalating to SIGKILL
ui/index.js       the tab (a single module, as CloudCLI loads it from a blob URL)
dev/              preview server, sample data and the Docker demo
test/             tests for all of the above
```

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to set up, test and preview your changes.

## AI usage

The changes in this fork (following the CloudCLI host's theme, the **Agents** tab name and header, Workflow support, Codex and Antigravity support, and stopping CloudCLI's turns through CloudCLI) were written with an AI coding assistant. They are covered by `npm test` and were checked in the preview and in a CloudCLI build in light and dark themes, but treat what the tab shows as a guide, and check before you stop anything important.

## License

[MIT](LICENSE)

Agent Monitor is a community plugin. It is not affiliated with Anthropic, OpenAI, Google or the CloudCLI project. The agent marks are the ones CloudCLI shows (Claude and Codex are their makers' trademarks; the Antigravity mark is CloudCLI's own drawing).
