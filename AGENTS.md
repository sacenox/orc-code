# Orc Code

An coding cli orchestrator, provides an thin orchestration layer to drive multiple cli agents defined by the user.

## Philosophy

Orc is a tool for developers, transparency and detailed reporting of what is happening is crucial.
Orc needs to be stable, deterministic and predictable to be a trusted developer tool.
CLI and Terminal focused, including support for rendering with ansi codes and varied charatcter widths content.

## Problem

Claude Code, Codex, Opencode, Pi Coding agent, my own mini-coder, all are incredible tools with varied use cases, mostly cross provider compatability and efficient use of existing subscription models. Anthropic forbids 3rd party clients from using subscriptions, and while some coding agents still support it by impersonating Claude Code, this is fragile. Other providers also have mixed usage rules, with the exception of openai, which has publicly stated they allow 3rd party coding agents to use their subscriptions.

## How does Orc solve it

By letting the user configure (or discover at start) the available cli agents available and their commands optionally, we can use them by orchestarting the users requests using said commands. The user has to login or configure each agent they want to use on those agents, outside of orc. Orc is only responsible for the orchestration layer, agent selection and session management.

Most coding agents have what is best described as "one-shot" or headless mode, where the prompt and config are provided via arguments. This will allow orc to expose and use those controls to the user.

## What Orc doesn't do

Orc itself is not a coding agent, it delegates to the user configured agent for everything.

## UX/UI

Orc provides an append-only, shell compliant output and an input prompt to the user. Common shell keybinds should all work. And it should feel responsive and fast to the user.

### First run

These are bootstrapping actions, they only happen if its the first run or there are no agents enabled.

- User is presented to select which discovered agents are enabled.
- User can add the shell command to use a custom agent that was not discovered.

### New session

Display a minimal prompt input to the user with a banner/statusline displaying the enabled agents and the currently selected one. Creates a title based on the first 50 characters of the first user input.

### Session interaction

A coding agent focused conversation log, with high transparency to the user, including reporting errors and warnings. After each agent interaction, orc checks for updates to the diff and displays the agent response and the diff in a clear readable output.

### Prompt

Minimal prompt with banner/statusline in the live above of the cursor for user input.
Filepath shell-like completion. Tab autocompletes if only one match, otherwise shows a select to the user.
Has user input history with CTRL+R to show a select for recent inputs, and a way to clear the input.

## Session management

Most code editors have their own notion of sessions, we will need to manage this and proxy them to the user, so we can maintain continuity in conversations by re-using sessions via cli. When listing sessions we need to clearly label which agent is the owner of that session.

## Commands

Commands are exposed both as cli flags `-o, --option <args>` and prompt slash-commands `/option <args>`.

- `/agent <name>` chooses the active agent, name is the command for the agent `/agent claude` or `/agent pi`. This implicitly creates a new session, copying the behaviour of `/fork`
- `/session` shows a selector of recent sessions, let's the user jump between sessions by selecting one.
- `/fork` uses the agent to create a summary of the conversation and starts a new one with the summary in the context as the first message

## Tech/dependencies

Use Typescript and Bun.js

For coloring output:

- yoctocolors
- yoctoselect (our library)
- yoctomarkdown (our library)

Runtime, package management, repo tooling

- Bun.js - **IMPORTANT** - Always prefer bun natives over node apis when writting code.
- biomejs for linting - Very strict linting rules.
- Prettier for formatting everything and sorting imports/whitespace fixes.
- knip and jscpd and typescheck for static analysis
- Left hook for pre-commit hook
