#!/usr/bin/env bun

import { randomUUID } from "node:crypto";
import { discoverAgents } from "./agents.js";
import { saveSession, updateSessionAgentId } from "./db.js";
import { printBanner, printEvent } from "./display.js";

function parseArgs(argv: string[]): {
	resume?: string;
	prompt?: string;
} {
	const args = argv.slice(2);
	let resume: string | undefined;
	let prompt: string | undefined;

	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if ((arg === "-r" || arg === "--resume") && i + 1 < args.length) {
			resume = args[++i];
		} else if (!prompt && !arg.startsWith("-")) {
			prompt = arg;
		}
	}

	return { resume, prompt };
}

async function main(): Promise<void> {
	const { resume, prompt } = parseArgs(process.argv);

	if (!prompt) {
		console.error("Usage: orc <prompt>");
		console.error("       orc -r <session-id> <prompt>");
		process.exit(1);
	}

	const agents = await discoverAgents();
	if (agents.length === 0) {
		console.error("No agent CLIs found in $PATH. Install claude or codex.");
		process.exit(1);
	}

	const agent = agents[0];
	printBanner(agent.name);

	const orcSessionId = randomUUID();
	const title = prompt.slice(0, 50);

	saveSession(orcSessionId, null, agent.name, title);

	const ap = resume ? agent.resumeSession(resume, prompt) : agent.createSession(prompt);

	console.log(` ${agent.name} ⟶ ${resume ? `resuming ${resume}` : "new session"}`);
	console.log();

	for await (const event of ap.events) {
		printEvent(event);
	}

	const result = await ap.result;
	if (result.sessionId) {
		updateSessionAgentId(orcSessionId, result.sessionId);
	}

	console.log();
	console.log(`orc session: ${orcSessionId}`);
	if (result.sessionId) {
		console.log(`agent session: ${result.sessionId}`);
	}

	process.exit(result.exitCode);
}

main();
