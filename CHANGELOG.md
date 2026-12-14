# Changelog

Notable changes to Agent Monitor. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [semantic versioning](https://semver.org/).

## [Unreleased]

### Added

- Antigravity turns CloudCLI started stop through CloudCLI too: the host's `listRunningSessions()` names the CloudCLI session of each agent process it started, by pid, so Stop on an `agy acp` card uses `stopSession` and the chat records a stop instead of "agy stopped unexpectedly". Hosts without it are signalled as before.
- Processes CloudCLI runs under (its server, and for example a terminal Claude Code session that started it) show *Runs CloudCLI* instead of Stop, and the backend refuses to signal them. Cards for work CloudCLI did not start are tagged *Not started by CloudCLI*, and their confirmation says so.
- Stop on a turn CloudCLI started (Claude Code or Codex) goes through CloudCLI's own stop, the host's `stopSession`, so the chat records a stopped turn instead of an error; Stop on a shell that is one of that session's background tasks uses the host's `stopBackgroundTask`. The tab feature-detects both and signals as before for work started elsewhere, for Antigravity, when CloudCLI has no such turn or task running, and on CloudCLI versions without them. A refusal or failure from CloudCLI is shown and no signal is sent. The confirmation hint says which of the two will happen.

- Codex: `codex app-server` processes (one per CloudCLI turn), `codex exec` and the terminal UI, with the thread's project, last prompt, model and version from the rollout Codex has open, the tool call its turn is waiting on, its sub-agents with their nickname and current call, and the commands it runs, as background command sessions or as the call a thread waits on. Codex's MCP servers are left out. Stop sends Codex `SIGTERM`, on which it records the turn as interrupted and stops its commands, and then stops anything below it that survived.
- Antigravity: `agy acp` turns with their project, whether permissions are bypassed, and the commands and processes agy started. Stop signals agy's process group, as CloudCLI does.
- Commands a Codex or Antigravity process left running when it exited, under a *Left running by* card for its session, stoppable while they keep the pid and start time they had.
- The agent's CloudCLI name and logo on every card, a filter by agent when more than one is running, and *This chat* / *This project* tags for the session and project open in CloudCLI.

- Workflows started with the Workflow tool, under each process: the run's name, how many of its agents have finished, and its running agents with their label, phase and current tool call. A session whose turn has ended while a workflow runs is now *Background* instead of *Idle*, workflow agents count in *Agents running*, and their shells show as their tool calls.

### Fixed

- A finished agent nested under a running one no longer pulses as if it were running.

### Changed

- Motion follows the host's tokens (`--motion-ease`, `--motion-spring`, `--motion-fast`, `--motion-base`): new cards, rows and notices animate in once, buttons give under the pointer, and nothing animates with reduced motion. Keyboard focus stays on the same button across refreshes, and the header is more compact on phones.
- The empty state, subtitle and stop hints name all three agents, and Codex and Antigravity cards call their shells *Commands*.
- The tab takes its colours, fonts (Geist and Geist Mono) and corner radius from the CloudCLI host's theme variables, with built-in fallbacks for hosts that lack them. Status colours were retuned to sit on those backgrounds in both themes.
- The tab is called **Agents** in CloudCLI's tab bar and in its own header.
- The header is laid out like CloudCLI's built-in Browser tab: a bar with the tab's icon, title and subtitle, an icon-only refresh button, and a strip below it with the counts and the last update. It stays in place while the list scrolls, and notices appear under it as full-width bars.
- Fallback colours match the host theme's exact values, including its new dark border colour, and badges, buttons and dividers follow the host's shapes.

## [0.1.0] - 2026-10-01

First release.

### Added

- A CloudCLI tab listing running Claude Code processes with session title, project, PID, uptime, CPU and memory, and a Working, Background or Idle status.
- The subagents of each process, nested under the agent that started them, with their current tool call, start time and last activity. Finished agents on request.
- The Bash tool shells of each process, marked as background work or as a pending tool call.
- Stop for a process or a single shell, with a confirmation click, a SIGKILL fallback and cleanup of leftover shells.
- Light and dark theme, English and Korean.

[0.1.0]: https://github.com/notetook/cloudcli-plugin-agent-monitor/releases/tag/v0.1.0
