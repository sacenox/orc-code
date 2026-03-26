import type { AgentEvent } from "@orc-code/types";

export function printBanner(agentName: string): void {
	console.log(`orc (${agentName})`);
	console.log("─".repeat(45));
	console.log();
}

export function printEvent(event: AgentEvent): void {
	switch (event.type) {
		case "text":
			console.log(` ● text  ${event.content}`);
			break;
		case "tool_use":
			console.log(` ● tool_use  ${event.tool}`);
			break;
		case "tool_result":
			if (event.error) {
				console.log(` ● tool_result  (error) ${event.output.slice(0, 120)}`);
			} else {
				const size = event.output.length;
				console.log(` ● tool_result  (${formatSize(size)})`);
			}
			break;
		case "usage": {
			const t = event.tokens;
			const parts: string[] = [];
			if (t.inputTokens) parts.push(`in:${t.inputTokens}`);
			if (t.outputTokens) parts.push(`out:${t.outputTokens}`);
			if (t.cacheReadTokens) parts.push(`cache_read:${t.cacheReadTokens}`);
			console.log(` ● usage  ${parts.join(" ")}`);
			break;
		}
		case "error":
			console.error(` ✖ error  ${event.message}`);
			break;
		case "done":
			console.log(` ✔ done  session ${event.sessionId}`);
			break;
	}
}

function formatSize(bytes: number): string {
	if (bytes < 1024) return `${bytes}b`;
	return `${(bytes / 1024).toFixed(1)}kb`;
}
