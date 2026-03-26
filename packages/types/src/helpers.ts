import type { AgentEvent, AgentProcess, AgentResult } from "./index.js";

export type LineParseFn = (raw: string) => AgentEvent[];
export type SessionIdExtractFn = (raw: string, events: AgentEvent[]) => string | null;

/**
 * Spawns a CLI process and streams its stdout through a line parser,
 * yielding normalized AgentEvents.
 */
export function spawnAgentProcess(
	command: string,
	args: string[],
	parseLine: LineParseFn,
	extractSessionId: SessionIdExtractFn,
	cwd?: string,
): AgentProcess {
	const child = Bun.spawn([command, ...args], {
		cwd: cwd ?? process.cwd(),
		stdin: "ignore",
		stdout: "pipe",
		stderr: "pipe",
	});

	let resolvedSessionId: string | null = null;

	function processLine(line: string) {
		const events = parseLine(line);
		const sid = extractSessionId(line, events);
		if (sid) resolvedSessionId = sid;
		return events;
	}

	async function* streamEvents(): AsyncIterable<AgentEvent> {
		const reader = child.stdout.getReader();
		const decoder = new TextDecoder();
		let buffer = "";

		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			buffer += decoder.decode(value, { stream: true });

			const lines = buffer.split("\n");
			buffer = lines.pop() ?? "";

			for (const line of lines) {
				yield* processLine(line);
			}
		}

		if (buffer.trim()) {
			yield* processLine(buffer);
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

/** Check if a command exists in $PATH */
export async function checkCommand(command: string): Promise<boolean> {
	try {
		const proc = Bun.spawn(["which", command], {
			stdin: "ignore",
			stdout: "ignore",
			stderr: "ignore",
		});
		const code = await proc.exited;
		return code === 0;
	} catch {
		return false;
	}
}
