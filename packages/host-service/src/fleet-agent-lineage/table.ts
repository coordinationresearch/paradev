import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { HostDb } from "../db";

export const LINEAGE_RUN_STATUSES = [
	"working",
	"waiting",
	"done",
	"failed",
] as const;
export type LineageRunStatus = (typeof LINEAGE_RUN_STATUSES)[number];

/**
 * Kept out of db/schema.ts: a fork migration would collide with upstream's
 * next one. A new column needs its own ALTER TABLE in createLineageTable.
 *
 * An "agent" row's id is the terminal it was born in, and terminal_id is where
 * it runs now. A "run" row is a tool's own work, such as a Codex or cloud lane
 * builder, and has no terminal on this host.
 */
export const fleetAgentLineage = sqliteTable(
	"fleet_agent_lineage",
	{
		id: text().primaryKey(),
		kind: text().notNull().$type<"agent" | "run">(),
		workspaceId: text("workspace_id").notNull(),
		label: text().notNull(),
		title: text(),
		terminalId: text("terminal_id"),
		chatSessionId: text("chat_session_id"),
		agentId: text("agent_id"),
		launchId: text("launch_id"),
		agentSessionId: text("agent_session_id"),
		engine: text(),
		link: text(),
		runStatus: text("run_status").$type<LineageRunStatus>(),
		parentHostId: text("parent_host_id").notNull(),
		parentWorkspaceId: text("parent_workspace_id").notNull(),
		parentTerminalId: text("parent_terminal_id").notNull(),
		parentAgentId: text("parent_agent_id"),
		parentLaunchId: text("parent_launch_id"),
		parentAgentSessionId: text("parent_agent_session_id"),
		parentChatSessionId: text("parent_chat_session_id"),
		createdAt: integer("created_at").notNull(),
		lastSeenAt: integer("last_seen_at"),
		endedAt: integer("ended_at"),
	},
	(table) => [
		index("fleet_agent_lineage_workspace_id_idx").on(table.workspaceId),
	],
);

export type LineageRow = typeof fleetAgentLineage.$inferSelect;

export function createLineageTable(db: HostDb): void {
	db.run(sql`CREATE TABLE IF NOT EXISTS fleet_agent_lineage (
		id TEXT PRIMARY KEY NOT NULL,
		kind TEXT NOT NULL,
		workspace_id TEXT NOT NULL,
		label TEXT NOT NULL,
		title TEXT,
		terminal_id TEXT,
		chat_session_id TEXT,
		agent_id TEXT,
		launch_id TEXT,
		agent_session_id TEXT,
		engine TEXT,
		link TEXT,
		run_status TEXT,
		parent_host_id TEXT NOT NULL,
		parent_workspace_id TEXT NOT NULL,
		parent_terminal_id TEXT NOT NULL,
		parent_agent_id TEXT,
		parent_launch_id TEXT,
		parent_agent_session_id TEXT,
		parent_chat_session_id TEXT,
		created_at INTEGER NOT NULL,
		last_seen_at INTEGER,
		ended_at INTEGER
	)`);
	db.run(
		sql`CREATE INDEX IF NOT EXISTS fleet_agent_lineage_workspace_id_idx ON fleet_agent_lineage (workspace_id)`,
	);
}
