import type { Subprocess } from "bun";

// ── Agent Events ──────────────────────────────────────────────

export type AgentEvent =
	| { type: "text"; content: string }
	| { type: "tool_use"; tool: string; args?: unknown }
	| { type: "tool_result"; output: string; error?: boolean }
	| { type: "error"; message: string }
	| { type: "done"; sessionId: string }
	| { type: "usage"; tokens: TokenUsage };

export interface TokenUsage {
	inputTokens?: number;
	outputTokens?: number;
	cacheReadTokens?: number;
	cacheWriteTokens?: number;
}

// ── Agent Process ─────────────────────────────────────────────

export interface AgentProcess {
	/** Raw subprocess handle for lifecycle management */
	child: Subprocess;
	/** Normalized event stream */
	events: AsyncIterable<AgentEvent>;
	/** Resolves when the process exits */
	result: Promise<AgentResult>;
}

export interface AgentResult {
	sessionId: string | null;
	exitCode: number;
}

// ── Agent Plugin ──────────────────────────────────────────────

export interface AgentSessionOpts {
	cwd?: string;
}

export interface AgentPlugin {
	/** Identifier used in /agent command and the DB */
	name: string;
	/** Binary name to look for in $PATH */
	command: string;
	/** Default flags for all invocations */
	opts: string[];
	/** Checks if the binary exists in $PATH */
	isAvailable(): Promise<boolean>;
	/** Spawns a new agent session */
	createSession(prompt: string, opts?: AgentSessionOpts): AgentProcess;
	/** Sends a follow-up prompt to an existing session */
	resumeSession(sessionId: string, prompt: string, opts?: AgentSessionOpts): AgentProcess;
}

export { checkCommand, spawnAgentProcess } from "./helpers.js";
export type { LineParseFn, SessionIdExtractFn } from "./helpers.js";
