import type { AgentEvent } from "@orc-code/types";

interface ClaudeContentBlock {
	type: string;
	text?: string;
	name?: string;
	input?: unknown;
	thinking?: string;
}

interface ClaudeToolResultContent {
	type: string;
	tool_use_id?: string;
	content?: string;
	is_error?: boolean;
}

interface ClaudeLine {
	type: string;
	subtype?: string;
	session_id?: string;
	message?: {
		content?: (ClaudeContentBlock | ClaudeToolResultContent)[];
	};
	is_error?: boolean;
	result?: string;
	total_cost_usd?: number;
	usage?: {
		input_tokens?: number;
		output_tokens?: number;
		cache_read_input_tokens?: number;
		cache_creation_input_tokens?: number;
	};
}

export function parseLine(raw: string): AgentEvent[] {
	const trimmed = raw.trim();
	if (trimmed === "") return [];

	let line: ClaudeLine;
	try {
		line = JSON.parse(trimmed);
	} catch {
		return [];
	}

	const events: AgentEvent[] = [];

	switch (line.type) {
		case "system":
			// init event — no user-facing output
			break;

		case "assistant": {
			const blocks = line.message?.content ?? [];
			for (const block of blocks) {
				if (block.type === "text" && "text" in block && block.text) {
					events.push({ type: "text", content: block.text });
				} else if (block.type === "tool_use" && "name" in block) {
					events.push({
						type: "tool_use",
						tool: (block as ClaudeContentBlock).name ?? "unknown",
						args: (block as ClaudeContentBlock).input,
					});
				}
				// skip thinking blocks
			}
			break;
		}

		case "user": {
			const blocks = line.message?.content ?? [];
			for (const block of blocks) {
				if (block.type === "tool_result") {
					const tr = block as ClaudeToolResultContent;
					events.push({
						type: "tool_result",
						output: tr.content ?? "",
						error: tr.is_error,
					});
				}
			}
			break;
		}

		case "result": {
			if (line.usage) {
				events.push({
					type: "usage",
					tokens: {
						inputTokens: line.usage.input_tokens,
						outputTokens: line.usage.output_tokens,
						cacheReadTokens: line.usage.cache_read_input_tokens,
						cacheWriteTokens: line.usage.cache_creation_input_tokens,
					},
				});
			}
			if (line.is_error) {
				events.push({
					type: "error",
					message: line.result ?? "Unknown error",
				});
			}
			events.push({
				type: "done",
				sessionId: line.session_id ?? "",
			});
			break;
		}

		// rate_limit_event etc — ignored
	}

	return events;
}
