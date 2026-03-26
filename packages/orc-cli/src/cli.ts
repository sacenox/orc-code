#!/usr/bin/env bun

import { randomUUID } from "node:crypto";
import { discoverAgents, saveSession, updateSessionAgentId } from "orc-code";
import type { AgentPlugin, AgentProcess } from "@orc-code/types";
import { printBanner, printEvent } from "./display.js";
import { closePrompt, readPrompt } from "./prompt.js";

function parseArgs(argv: string[]): {
	resume?: string;
	prompt?: string;
	agent?: string;
} {
	const args = argv.slice(2);
	let resume: string | undefined;
	let prompt: string | undefined;
	let agent: string | undefined;

	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if ((arg === "-r" || arg === "--resume") && i + 1 < args.length) {
			resume = args[++i];
		} else if ((arg === "-a" || arg === "--agent") && i + 1 < args.length) {
			agent = args[++i];
		} else if (!prompt && !arg.startsWith("-")) {
			prompt = arg;
		}
	}

	return { resume, prompt, agent };
}

async function runTurn(ap: AgentProcess): Promise<string | null> {
	for await (const event of ap.events) {
		printEvent(event);
	}
	const result = await ap.result;
	return result.sessionId;
}

async function main(): Promise<void> {
	const { resume, prompt: initialPrompt, agent: agentName } = parseArgs(process.argv);

	const agents = await discoverAgents();
	if (agents.length === 0) {
		console.error("No agent CLIs found in $PATH. Install claude or codex.");
		process.exit(1);
	}

	const agent: AgentPlugin | undefined = agentName
		? agents.find((a) => a.name === agentName)
		: agents[0];
	if (!agent) {
		console.error(
			`Agent "${agentName}" not found. Available: ${agents.map((a) => a.name).join(", ")}`,
		);
		process.exit(1);
	}

	printBanner(agent.name);

	const orcSessionId = randomUUID();
	let agentSessionId: string | null = resume ?? null;

	// Get the first prompt — either from CLI args or interactively
	let prompt: string | null = initialPrompt ?? (await readPrompt("> "));
	if (!prompt) {
		process.exit(0);
	}

	// Save session with title from first prompt
	saveSession(orcSessionId, agentSessionId, agent.name, prompt.slice(0, 50));

	// Main loop: send prompt, stream response, ask for next prompt
	while (prompt) {
		const ap = agentSessionId
			? agent.resumeSession(agentSessionId, prompt)
			: agent.createSession(prompt);

		console.log(
			`\n ${agent.name} ⟶ ${agentSessionId ? `session ${agentSessionId}` : "new session"}\n`,
		);

		const sid = await runTurn(ap);
		if (sid) {
			agentSessionId = sid;
			updateSessionAgentId(orcSessionId, agentSessionId);
		}

		// One-shot mode: if prompt was passed as CLI arg and no --resume, exit after first turn
		if (initialPrompt && !resume) {
			break;
		}

		console.log();
		prompt = await readPrompt("> ");
	}

	closePrompt();
	console.log();
	console.log(`orc session: ${orcSessionId}`);
	if (agentSessionId) {
		console.log(`agent session: ${agentSessionId}`);
	}
}

main();
