import type { AgentEvent } from "@orc-code/types";

interface CodexItem {
	id?: string;
	type?: string;
	text?: string;
	command?: string;
	aggregated_output?: string;
	exit_code?: number | null;
	status?: string;
}

interface CodexLine {
	type: string;
	thread_id?: string;
	item?: CodexItem;
	usage?: {
		input_tokens?: number;
		cached_input_tokens?: number;
		output_tokens?: number;
	};
}

export function parseLine(raw: string): AgentEvent[] {
	const trimmed = raw.trim();
	if (trimmed === "") return [];

	let line: CodexLine;
	try {
		line = JSON.parse(trimmed);
	} catch {
		return [];
	}

	const events: AgentEvent[] = [];

	switch (line.type) {
		case "item.completed": {
			const item = line.item;
			if (!item) break;

			if (item.type === "agent_message" && item.text) {
				events.push({ type: "text", content: item.text });
			} else if (item.type === "command_execution") {
				events.push({
					type: "tool_result",
					output: item.aggregated_output ?? "",
					error: item.exit_code !== null && item.exit_code !== undefined && item.exit_code !== 0,
				});
			}
			break;
		}

		case "item.started": {
			const item = line.item;
			if (!item) break;

			if (item.type === "command_execution" && item.command) {
				events.push({
					type: "tool_use",
					tool: "command_execution",
					args: item.command,
				});
			}
			break;
		}

		case "turn.completed": {
			if (line.usage) {
				events.push({
					type: "usage",
					tokens: {
						inputTokens: line.usage.input_tokens,
						outputTokens: line.usage.output_tokens,
						cacheReadTokens: line.usage.cached_input_tokens,
					},
				});
			}
			break;
		}

		// thread.started, turn.started — no user-facing output
	}

	return events;
}

export function extractThreadId(raw: string): string | null {
	const trimmed = raw.trim();
	if (trimmed === "") return null;

	try {
		const line = JSON.parse(trimmed) as CodexLine;
		if (line.type === "thread.started" && line.thread_id) {
			return line.thread_id;
		}
	} catch {
		// ignore
	}
	return null;
}
