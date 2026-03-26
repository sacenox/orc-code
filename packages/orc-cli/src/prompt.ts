import { type Interface, createInterface } from "node:readline/promises";

let rl: Interface | null = null;
let stdinClosed = false;

function getReadline(): Interface | null {
	if (stdinClosed) return null;
	if (!rl) {
		rl = createInterface({
			input: process.stdin,
			output: process.stdout,
		});
		rl.on("close", () => {
			rl = null;
			stdinClosed = true;
		});
	}
	return rl;
}

/** Read a line from the user. Returns null on EOF (Ctrl+D) or empty input. */
export async function readPrompt(prefix: string): Promise<string | null> {
	const readline = getReadline();
	if (!readline) return null;
	try {
		const line = await readline.question(prefix);
		return line.trim() || null;
	} catch {
		return null;
	}
}

export function closePrompt(): void {
	if (rl) {
		rl.close();
		rl = null;
	}
}
