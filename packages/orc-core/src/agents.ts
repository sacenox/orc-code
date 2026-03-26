import claude from "@orc-code/plugin-claude";
import codex from "@orc-code/plugin-codex";
import type { AgentPlugin } from "@orc-code/types";
import { upsertAgent } from "./db.js";

const builtinPlugins: AgentPlugin[] = [claude, codex];

export async function discoverAgents(): Promise<AgentPlugin[]> {
	const available: AgentPlugin[] = [];
	for (const plugin of builtinPlugins) {
		if (await plugin.isAvailable()) {
			upsertAgent(plugin.name, plugin.command);
			available.push(plugin);
		}
	}
	return available;
}
