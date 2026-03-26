import type { AgentEvent, AgentPlugin, AgentProcess, AgentSessionOpts } from "@orc-code/types";
import { checkCommand, spawnAgentProcess } from "@orc-code/types";
import { parseLine } from "./parser.js";

function extractSessionId(_raw: string, events: AgentEvent[]): string | null {
	for (const event of events) {
		if (event.type === "done") return event.sessionId;
	}
	return null;
}

const plugin: AgentPlugin = {
	name: "claude",
	command: "claude",
	opts: ["-p", "--output-format", "stream-json", "--verbose", "--dangerously-skip-permissions"],

	isAvailable: () => checkCommand("claude"),

	createSession(prompt: string, opts?: AgentSessionOpts): AgentProcess {
		return spawnAgentProcess(
			"claude",
			[...this.opts, prompt],
			parseLine,
			extractSessionId,
			opts?.cwd,
		);
	},

	resumeSession(sessionId: string, prompt: string, opts?: AgentSessionOpts): AgentProcess {
		return spawnAgentProcess(
			"claude",
			[...this.opts, "--resume", sessionId, prompt],
			parseLine,
			extractSessionId,
			opts?.cwd,
		);
	},
};

export default plugin;
