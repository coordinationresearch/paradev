import { Database } from "bun:sqlite";
import { beforeEach, describe, expect, it } from "bun:test";
import { resolve } from "node:path";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import type { HostDb } from "../db";
import * as schema from "../db/schema";
import {
	hostAgentConfigs,
	terminalAgentBindings,
	terminalSessions,
} from "../db/schema";
import { listRestorableSessions } from "./fleet-restore-session";

const MIGRATIONS_FOLDER = resolve(import.meta.dir, "../../drizzle");
const HOUR = 60 * 60_000;

let db: HostDb;

beforeEach(() => {
	const memory = drizzle(new Database(":memory:"), { schema });
	migrate(memory, { migrationsFolder: MIGRATIONS_FOLDER });
	db = memory as unknown as HostDb;
	db.insert(hostAgentConfigs)
		.values({
			id: "00000000-0000-0000-0000-000000000001",
			presetId: "claude",
			label: "Claude",
			command: "claude",
			promptTransport: "argv",
			resumeArgsJson: JSON.stringify(["--resume"]),
			displayOrder: 0,
		})
		.run();
});

function agentRan(
	terminalId: string,
	run: Partial<typeof terminalAgentBindings.$inferInsert>,
	terminal: Partial<typeof terminalSessions.$inferInsert> = {},
) {
	db.insert(terminalSessions)
		.values({
			id: terminalId,
			originWorkspaceId: "ws-1",
			createdAt: 1,
			...terminal,
		})
		.run();
	db.insert(terminalAgentBindings)
		.values({
			terminalId,
			workspaceId: "ws-1",
			agentId: "claude",
			agentSessionId: `chat-${terminalId}`,
			startedAt: 1,
			lastEventAt: 2,
			lastEventType: "Stop",
			...run,
		})
		.run();
}

function restorable({
	holdsConversation = true,
	workspaceId = "ws-1",
	running = [] as string[],
} = {}) {
	return listRestorableSessions(
		db,
		workspaceId,
		new Set(running),
		() => holdsConversation,
	).map(({ terminalId, diedLast }) => ({ terminalId, diedLast }));
}

describe("listRestorableSessions", () => {
	it("brings back every session one crash ended, and not another workspace's", () => {
		agentRan("t1", { endedAt: 5 * HOUR, endReason: "terminal-exited" });
		agentRan("t2", { endedAt: 5 * HOUR + 10, endReason: "terminal-exited" });
		agentRan("t3", {
			workspaceId: "ws-2",
			endedAt: 5 * HOUR,
			endReason: "terminal-exited",
		});
		expect(restorable()).toEqual([
			{ terminalId: "t2", diedLast: true },
			{ terminalId: "t1", diedLast: true },
		]);
	});

	it("only offers a crashed session once something was closed after it, a plain terminal too", () => {
		agentRan("t1", { endedAt: HOUR, endReason: "terminal-exited" });
		expect(restorable()).toEqual([{ terminalId: "t1", diedLast: true }]);
		db.insert(terminalSessions)
			.values({
				id: "shell",
				originWorkspaceId: "ws-1",
				createdAt: 1,
				status: "disposed",
				disposeRequestedAt: HOUR + 30_000,
			})
			.run();
		expect(restorable()).toEqual([{ terminalId: "t1", diedLast: false }]);
	});

	it("still brings back the rest of a crash after one of them was resumed", () => {
		agentRan("t1", { endedAt: HOUR, endReason: "terminal-exited" });
		agentRan(
			"t2",
			{ endedAt: HOUR, endReason: "resumed" },
			{ status: "disposed", disposeRequestedAt: 2 * HOUR },
		);
		expect(restorable()).toEqual([{ terminalId: "t1", diedLast: true }]);
	});

	it("brings back all of a big crash, and offers a few older ones", () => {
		for (let i = 0; i < 6; i++) {
			agentRan(`new-${i}`, { endedAt: 9 * HOUR, endReason: "terminal-exited" });
			agentRan(`old-${i}`, { endedAt: HOUR + i, endReason: "terminal-exited" });
		}
		const sessions = restorable();
		expect(sessions.filter(({ diedLast }) => diedLast)).toHaveLength(6);
		expect(sessions.filter(({ diedLast }) => !diedLast)).toHaveLength(3);
	});

	it("leaves out a session that was closed, moved, quit or already resumed", () => {
		agentRan("closed-or-moved", { endedAt: HOUR, endReason: "disposed" });
		agentRan("quit", { endedAt: HOUR, endReason: "detached" });
		agentRan("resumed", { endedAt: HOUR, endReason: "resumed" });
		expect(restorable()).toEqual([]);
	});

	it("leaves out a session whose terminal is still being closed", () => {
		agentRan(
			"t1",
			{ endedAt: HOUR, endReason: "terminal-exited" },
			{ disposeRequestedAt: HOUR },
		);
		expect(restorable()).toEqual([]);
	});

	it("leaves out a crashed session that ran again in a later terminal", () => {
		const agentSessionId = "one-chat";
		agentRan("t1", {
			agentSessionId,
			endedAt: HOUR,
			endReason: "terminal-exited",
		});
		agentRan("t2", {
			agentSessionId,
			startedAt: 2 * HOUR,
			endedAt: 2 * HOUR + 10,
			endReason: "disposed",
		});
		expect(restorable()).toEqual([]);
	});

	it("offers a session only where it last ran, whichever workspace that was", () => {
		const agentSessionId = "one-chat";
		agentRan("t1", {
			agentSessionId,
			endedAt: HOUR,
			endReason: "terminal-exited",
		});
		agentRan("t2", {
			agentSessionId,
			workspaceId: "ws-2",
			startedAt: 2 * HOUR,
		});
		expect(restorable()).toEqual([]);
		db.update(terminalAgentBindings)
			.set({ endedAt: 3 * HOUR, endReason: "terminal-exited" })
			.where(eq(terminalAgentBindings.terminalId, "t2"))
			.run();
		expect(restorable()).toEqual([]);
		expect(restorable({ workspaceId: "ws-2" })).toHaveLength(1);
	});

	it("leaves out a session that is running somewhere", () => {
		agentRan("t1", { endedAt: HOUR, endReason: "terminal-exited" });
		expect(restorable({ running: ["chat-t1"] })).toEqual([]);
	});

	it("leaves out a session that never held a conversation", () => {
		agentRan("t1", {
			lastEventType: "Attached",
			endedAt: HOUR,
			endReason: "terminal-exited",
		});
		expect(restorable({ holdsConversation: false })).toEqual([]);
		expect(restorable({ holdsConversation: true })).toHaveLength(1);
	});
});
