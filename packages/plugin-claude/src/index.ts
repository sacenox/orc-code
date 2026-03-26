import type {
	AgentEvent,
	AgentPlugin,
	AgentProcess,
	AgentResult,
	AgentSessionOpts,
} from "@orc-code/types";
import { parseLine } from "./parser.js";

function spawnAgent(args: string[], cwd?: string): AgentProcess {
	const child = Bun.spawn(["claude", ...args], {
		cwd: cwd ?? process.cwd(),
		stdout: "pipe",
		stderr: "pipe",
	});

	let resolvedSessionId: string | null = null;

	async function* streamEvents(): AsyncIterable<AgentEvent> {
		const reader = child.stdout.getReader();
		const decoder = new TextDecoder();
		let buffer = "";

		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			buffer += decoder.decode(value, { stream: true });

			const lines = buffer.split("\n");
			// keep the last incomplete line in the buffer
			buffer = lines.pop() ?? "";

			for (const line of lines) {
				const events = parseLine(line);
				for (const event of events) {
					if (event.type === "done") {
						resolvedSessionId = event.sessionId;
					}
					yield event;
				}
			}
		}

		// flush remaining buffer
		if (buffer.trim()) {
			const events = parseLine(buffer);
			for (const event of events) {
				if (event.type === "done") {
					resolvedSessionId = event.sessionId;
				}
				yield event;
			}
		}
	}

	const result: Promise<AgentResult> = child.exited.then((exitCode) => ({
		sessionId: resolvedSessionId,
		exitCode,
	}));

	return {
		child,
		events: streamEvents(),
		result,
	};
}

const plugin: AgentPlugin = {
	name: "claude",
	command: "claude",
	opts: ["-p", "--output-format", "stream-json", "--verbose", "--dangerously-skip-permissions"],

	async isAvailable(): Promise<boolean> {
		try {
			const proc = Bun.spawn(["which", "claude"], {
				stdout: "ignore",
				stderr: "ignore",
			});
			const code = await proc.exited;
			return code === 0;
		} catch {
			return false;
		}
	},

	createSession(prompt: string, opts?: AgentSessionOpts): AgentProcess {
		return spawnAgent([...this.opts, prompt], opts?.cwd);
	},

	resumeSession(sessionId: string, prompt: string, opts?: AgentSessionOpts): AgentProcess {
		return spawnAgent([...this.opts, "--resume", sessionId, prompt], opts?.cwd);
	},
};

export default plugin;
