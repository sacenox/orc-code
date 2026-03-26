import type { AgentPlugin, AgentProcess, AgentSessionOpts } from "@orc-code/types";

const plugin: AgentPlugin = {
	name: "claude",
	command: "claude",
	opts: ["--output-format", "stream-json", "--dangerously-skip-permissions"],

	async isAvailable(): Promise<boolean> {
		try {
			const proc = Bun.spawn(["which", "claude"], { stdout: "ignore", stderr: "ignore" });
			const code = await proc.exited;
			return code === 0;
		} catch {
			return false;
		}
	},

	createSession(_prompt: string, _opts?: AgentSessionOpts): AgentProcess {
		throw new Error("TODO: implement createSession");
	},

	resumeSession(_sessionId: string, _prompt: string, _opts?: AgentSessionOpts): AgentProcess {
		throw new Error("TODO: implement resumeSession");
	},
};

export default plugin;
