# Orc Code

Orc is a terminal-native orchestrator for coding agent CLIs. Instead of implementing its own agent runtime, Orc treats tools like Claude and Codex as interchangeable execution backends, giving the user one stable UX, one session model, and transparent control over which agent is active.

## Philosophy

Orc is a tool for developers, transparency and detailed reporting of what is happening is crucial.
Orc needs to be stable, deterministic and predictable to be a trusted developer tool.
CLI and Terminal focused, including support for rendering with ansi codes and varied character widths content.
Treat agent CLIs as user-owned execution backends, and build a stable terminal UX on top of them.

## Problem

Developers already use multiple coding agents — Claude Code, Codex, Opencode, Pi, mini-coder — because different agents are better at different tasks. But there's no unified way to switch between them, manage sessions across them, or maintain continuity when moving from one to another.

Each agent CLI also comes with its own subscription and access model. Anthropic forbids third-party clients from using Claude subscriptions, and while some agents work around this by impersonating Claude Code, that's fragile. Other providers have mixed rules — OpenAI being the notable exception, publicly allowing third-party agents to use their subscriptions. Using each agent's own CLI sidesteps these restrictions entirely, since the user authenticates directly with each provider.

## How does Orc solve it

Discover at startup the available agent CLIs, Orc can orchestrate the user's requests through them. The user logs in to or configures each agent CLI outside of Orc. Orc is only responsible for orchestration, agent selection, and session proxying.

Coding agents have good CLI interfaces and some can even force structured output. This is essential for Orc and basically the core of the idea. Orc provides a structured plugin api for users to add support for their coding agents. Orc will have a set of builtin plugins for some agent CLIs.

## What Orc doesn't do

Orc itself is not a coding agent, it delegates to the user-configured agent CLI for everything.

## Architecture Model

The basic mental model is that instead of implementing our own agent loops for each provider, we use the CLI interface of the active agent CLI as if it were a provider SDK:

- User inputs a prompt into Orc
- Orc prepares the command and CLI arguments for the active agent plugin
- Orc creates a new session with the active agent CLI using the user's prompt. Orc tracks the Orc session ID, the agent session ID, and the active agent plugin.
- Orc proxies the agent CLI session back to the user through a consistent interface.

We will leverage the agent CLI interface for everything, like appending messages to an existing session through CLI flags such as `--resume <id>`.

### Initial support, extensibility

We can't aim to support all coding agents out of the box, so Orc should support them through agent plugins. We will start with plugins for claude and codex.

Each agent plugin should provide a normalized API for the functionality Orc needs. A TypeScript module that exports functions fulfilling the contract is enough. Or a similar plugin format if that is sufficient.

We have claude and codex installed and available to use while we develop.

Orc runs agents in non-interactive mode with permission/approval bypass flags (`--dangerously-skip-permissions` for claude, `--full-auto` for codex). This is intentional — there is no human at the agent's TTY, Orc is the interface.

## Agent Plugin Contract

Every agent plugin is a TypeScript module that exports functions fulfilling this contract. Each operation has the same shape: build CLI args, spawn the process, stream parsed output, collect the agent session ID on exit.

### Core interface

- `name` — identifier used in `/agent` command and the DB (e.g. `"claude"`, `"codex"`)
- `command` — the binary name to look for in `$PATH` (e.g. `"claude"`, `"codex"`)
- `opts` --default flags to use on all invocations
- `isAvailable()` — checks if the binary exists in `$PATH`, returns boolean
- `createSession(prompt, opts?)` — spawns a new agent session, returns an `AgentProcess`
- `resumeSession(sessionId, prompt, opts?)` — sends a follow-up prompt to an existing session, returns an `AgentProcess`

### AgentProcess

The return value of every session operation:

- `child` — the raw `Bun.spawn` subprocess, for lifecycle management (kill, signal, etc.)
- `events` — an `AsyncIterable<AgentEvent>`, the normalized event stream
- `result` — a promise that resolves when the process exits, yielding `{ sessionId, exitCode }`

### AgentEvent

Both claude (`--output-format stream-json`) and codex (`--json` JSONL) support structured streaming output. Each agent plugin parses its agent CLI's raw JSON stream and emits normalized events:

- `{ type: "text", content: string }` — assistant text output
- `{ type: "tool_use", tool: string, args?: unknown }` — agent is invoking a tool
- `{ type: "tool_result", output: string, error?: boolean }` — tool execution result
- `{ type: "error", message: string }` — agent error
- `{ type: "done", sessionId: string }` — agent finished, includes the session ID for Orc to persist
- `{ type: "usage", tokens: {...} }` --To display token usage/cost

### What each agent plugin actually does

Each agent plugin is small — an arg builder and an output parser:

1. **Arg builder**: maps `(prompt, sessionId, opts)` to the agent's specific CLI flags. For example, claude resume is `claude -p "prompt" -r <id> --output-format stream-json --dangerously-skip-permissions`, codex resume is `codex exec resume <id> "prompt" --json --full-auto`.
2. **Output parser**: a transform that reads the agent CLI's raw JSON stream line by line and yields `AgentEvent` objects. This is the only non-trivial part per agent plugin, and it's a pure function — easy to test in isolation.

Plugins own the responsability of updating the contract with the cli agents when these update/change. This is a unfortunate but necessary churn.

### What Orc owns, not the plugins

- **Session listing** — neither agent CLI has a non-interactive list command. Orc's SQLite table handles this.
- **`/fork` composition** — Orc sends "Please summarize our current conversation" as a `resumeSession`, captures the text, then calls `createSession` on the target agent plugin with that summary. Agent plugins don't need to know about fork semantics. This is a lossy best effort, this is ok.

## Repo Structure

Bun workspace monorepo. The core CLI and each agent plugin are separate packages so plugins can be published and consumed independently.

```
orc-code/
├── packages/
│   ├── orc-core/             # Core library: agent discovery, session DB, plugin registry
│   │   ├── src/
│   │   └── package.json      # name: "orc-code"
│   ├── orc-cli/              # CLI interface: entrypoint, prompt, display
│   │   ├── src/
│   │   └── package.json      # name: "@orc-code/cli", bin: { "orc": ... }
│   ├── plugin-claude/        # Claude Code agent plugin
│   │   ├── src/
│   │   └── package.json      # name: "@orc-code/plugin-claude"
│   ├── plugin-codex/         # Codex agent plugin
│   │   ├── src/
│   │   └── package.json      # name: "@orc-code/plugin-codex"
│   └── types/                # Shared types (AgentPlugin, AgentEvent, AgentProcess) and helpers
│       ├── src/
│       └── package.json      # name: "@orc-code/types"
├── package.json              # workspaces: ["packages/*"]
└── biome.json
```

`@orc-code/types` is the plugin contract as a standalone package — third-party plugin authors depend on it and nothing else. `orc-code` (core) is a headless library that owns agent discovery, session persistence, and plugin registration — it has no terminal I/O. `@orc-code/cli` is the terminal interface that imports the core and provides the interactive UX. This separation allows other UIs (TUI, web, editor extensions) to build on the same core. Bun workspaces handle linking and resolution across packages.

## UX/UI

Orc provides an append-only, shell compliant output and an input prompt to the user. Common shell keybinds should all work. And it should feel responsive and fast to the user.

### First run

These are bootstrapping actions, they only happen if it's the first run or there are no agents enabled.

- Orc uses the $PATH env var to search for the commands defined by the available agent plugins (claude and codex initially)
- User is presented to select which discovered agent CLIs are enabled.

### New session

Display a minimal prompt input to the user with a banner/statusline displaying the enabled agent plugins and the active agent plugin. Creates a title based on the first 50 characters of the first user input.

### Session interaction

An agent-focused conversation log, with high transparency to the user, including reporting errors and warnings. After each agent interaction, Orc checks for updates to the diff and displays the agent response and the diff in a clear readable output.

For the diff, check if we are in a git repo, if so use git diff, otherwise skip the diff completly.

### Prompt

Minimal prompt with banner/statusline in the line above the cursor for user input.
Filepath shell-like completion. Tab autocompletes if only one match, otherwise shows a select to the user.
Has user input history with CTRL+R to show a select for recent inputs, and a way to clear the input.

## Session management

Most code editors have their own notion of sessions, and Orc needs to manage and proxy them to the user so continuity can be maintained by reusing agent sessions through the CLI. When listing sessions, Orc needs to clearly label which agent plugin owns each session. Most agent CLIs have CLI options to resume or continue sessions.

## Commands

Commands are exposed both as CLI flags `-o, --option <args>` and prompt slash-commands `/option <args>`.

- `/agent <name>` chooses the active agent plugin. The name matches the plugin name, such as `/agent claude` or `/agent pi`. This implicitly creates a new session, copying the behaviour of `/fork`.
- `/session` shows a selector of recent sessions and lets the user jump between sessions by selecting one.
- `/fork` uses the current agent session to create a summary of the conversation and starts a new session with that summary as the first message in context. This is just a synthetic user message: "Please summarize our current conversation", sent before creating the new session.

This is a thin layer on purpose. We don't need more.

## Tech/dependencies

Use Typescript and Bun.js

For coloring output:

- yoctocolors
- yoctoselect (our library, published in npm)
- yoctomarkdown (our library, published in npm)

Runtime, package management, repo tooling

- Bun.js - **IMPORTANT** - Always prefer bun natives over node apis when writing code.
- biomejs for linting - Very strict linting rules.
- Prettier for formatting everything and sorting imports/whitespace fixes.
- knip and jscpd and typescheck for static analysis
- Left hook for pre-commit hook

Persistence:

SQLite local db file. It should have a table for discovered agent CLIs and the user-configured agent plugins. This table should also track which plugins are enabled. Another important table should track the Orc session ID, the agent session ID, the agent plugin name, a simple title from truncated user input, and the parent Orc session ID, so Orc can proxy sessions, let the user switch between them, and create new ones. A table for user input history is also required.

This db file will be in the users app data/config folder; for example `.config/orc-code` in linux. We will use this folder for all persistence needs in the future, like logs and configs.

## Example Session

```
 orc v0.1.0 — agents: claude (active) · codex
─────────────────────────────────────────────────

> Add a retry with exponential backoff to the API client in src/api.ts

 claude ⟶ session abc-123
 ● tool_use  Read src/api.ts
 ● tool_result  (1.2kb)
 ● text  I'll add a retry wrapper with exponential backoff…
 ● tool_use  Edit src/api.ts
 ● tool_result  Applied edit
 ● text  Done. Added `withRetry()` that retries up to 3 times with 1s/2s/4s delays.
 ✔ done  session abc-123

  src/api.ts  +32 -4

> /agent codex

 Forking session abc-123 → summarizing…
 codex ⟶ session def-456 (forked from abc-123)

> Now add tests for the retry logic

 codex ⟶ session def-456
 ● tool_use  Read src/api.ts
 ● tool_result  (1.5kb)
 ● tool_use  Create src/api.test.ts
 ● tool_result  Created file
 ● text  Added tests covering success, retry on transient failure, and max retries exceeded.
 ✔ done  session def-456

  src/api.test.ts  +48 (new)

> /session
  ┌─────────────────────────────────────────────────┐
  │  Sessions                                       │
  │  ❯ def-456  codex  Add tests for the retry…    │
  │    abc-123  claude Add a retry with exponenti…  │
  └─────────────────────────────────────────────────┘
```
