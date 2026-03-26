import type { AgentEvent, AgentPlugin, AgentProcess, AgentSessionOpts } from "@orc-code/types";
import { checkCommand, spawnAgentProcess } from "@orc-code/types";
import { extractThreadId, parseLine } from "./parser.js";

function extractSessionId(raw: string, _events: AgentEvent[]): string | null {
	return extractThreadId(raw);
}

const plugin: AgentPlugin = {
	name: "codex",
	command: "codex",
	opts: ["exec", "--json", "--full-auto"],

	isAvailable: () => checkCommand("codex"),

	createSession(prompt: string, opts?: AgentSessionOpts): AgentProcess {
		const proc = spawnAgentProcess(
			"codex",
			[...this.opts, prompt],
			parseLine,
			extractSessionId,
			opts?.cwd,
		);
		return appendDoneEvent(proc);
	},

	resumeSession(sessionId: string, prompt: string, opts?: AgentSessionOpts): AgentProcess {
		const proc = spawnAgentProcess(
			"codex",
			[...this.opts, "resume", sessionId, prompt],
			parseLine,
			extractSessionId,
			opts?.cwd,
		);
		return appendDoneEvent(proc);
	},
};

/** Codex doesn't emit a done event — we synthesize one after the stream ends. */
function appendDoneEvent(proc: AgentProcess): AgentProcess {
	async function* withDone(): AsyncIterable<AgentEvent> {
		yield* proc.events;
		const { sessionId } = await proc.result;
		yield { type: "done", sessionId: sessionId ?? "" };
	}

	return {
		child: proc.child,
		events: withDone(),
		result: proc.result,
	};
}

export default plugin;
