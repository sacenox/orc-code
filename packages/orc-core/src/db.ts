import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { Database } from "bun:sqlite";

function getConfigDir(): string {
	const xdg = process.env.XDG_CONFIG_HOME;
	const base = xdg ?? join(process.env.HOME ?? "~", ".config");
	const dir = join(base, "orc-code");
	if (!existsSync(dir)) {
		mkdirSync(dir, { recursive: true });
	}
	return dir;
}

let _db: Database | null = null;

function getDb(): Database {
	if (_db) return _db;

	const dbPath = join(getConfigDir(), "orc.db");
	_db = new Database(dbPath);
	_db.run("PRAGMA journal_mode=WAL");

	_db.run(`
		CREATE TABLE IF NOT EXISTS agents (
			name TEXT PRIMARY KEY,
			command TEXT NOT NULL,
			enabled INTEGER NOT NULL DEFAULT 1
		)
	`);

	_db.run(`
		CREATE TABLE IF NOT EXISTS sessions (
			orc_session_id TEXT PRIMARY KEY,
			agent_session_id TEXT,
			agent_name TEXT NOT NULL,
			title TEXT NOT NULL,
			parent_orc_session_id TEXT,
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		)
	`);

	return _db;
}

export function upsertAgent(name: string, command: string): void {
	getDb().run(
		"INSERT INTO agents (name, command) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET command = excluded.command",
		[name, command],
	);
}

export function saveSession(
	orcSessionId: string,
	agentSessionId: string | null,
	agentName: string,
	title: string,
	parentOrcSessionId?: string,
): void {
	getDb().run(
		"INSERT INTO sessions (orc_session_id, agent_session_id, agent_name, title, parent_orc_session_id) VALUES (?, ?, ?, ?, ?)",
		[orcSessionId, agentSessionId, agentName, title, parentOrcSessionId ?? null],
	);
}

export function updateSessionAgentId(orcSessionId: string, agentSessionId: string): void {
	getDb().run("UPDATE sessions SET agent_session_id = ? WHERE orc_session_id = ?", [
		agentSessionId,
		orcSessionId,
	]);
}
