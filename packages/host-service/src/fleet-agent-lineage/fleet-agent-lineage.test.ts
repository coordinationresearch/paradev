import { Database } from "bun:sqlite";
import { beforeEach, describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import type { StartedBy } from "@superset/shared/fleet-agent-lineage";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import type { HostDb } from "../db/index.ts";
import * as schema from "../db/schema.ts";
import type { TerminalLifecycleEvent } from "../events/event-bus.ts";
import { TerminalAgentStore } from "../terminal-agents/index.ts";
import { requireLineage, startAgentLineage } from "./fleet-agent-lineage.ts";
import { createLineageTable, fleetAgentLineage } from "./table.ts";

const DAY = 24 * 60 * 60_000;
const T0 = 1_790_000_000_000;
const WORKSPACE = "workspace-child";
const CHILD = "terminal-child";
const LEAD: StartedBy = {
	hostId: "host-lead",
	workspaceId: "workspace-lead",
	terminalId: "terminal-lead",
	agentId: "claude",
	launchId: "launch-lead",
	agentSessionId: "session-lead",
};

describe("agent lineage", () => {
	let db: HostDb;
	let store: TerminalAgentStore;
	let time: number;
	let titles: { terminalId: string; title: string | null }[];
	let announced: string[];
	let lifecycle: Set<(event: TerminalLifecycleEvent) => void>;
	let stop: () => void;

	const start = (
		limits: { maxStoredRows?: number; maxSnapshotRows?: number } = {},
	) => {
		stop = startAgentLineage({
			...limits,
			db,
			terminalAgentStore: store,
			terminalTitles: () => titles,
			now: () => time,
			eventBus: {
				onTerminalLifecycle: (listener) => {
					lifecycle.add(listener);
					return () => lifecycle.delete(listener);
				},
				broadcastAgentBindingsChanged: ({ workspaceId }) =>
					announced.push(workspaceId),
			},
		});
	};
	const restart = (limits?: Parameters<typeof start>[0]) => {
		stop();
		store = new TerminalAgentStore();
		start(limits);
	};
	const lineage = () => requireLineage({ db });
	const row = (id = CHILD) =>
		db
			.select()
			.from(fleetAgentLineage)
			.where(eq(fleetAgentLineage.id, id))
			.get();
	const terminal = (id: string, status = "active") =>
		db.insert(schema.terminalSessions).values({ id, status }).run();
	const launch = (id = CHILD) => {
		terminal(id);
		lineage().recordAgent(LEAD, WORKSPACE, {
			kind: "terminal",
			sessionId: id,
			label: "Claude",
		});
	};
	const report = (
		event: Partial<Parameters<TerminalAgentStore["recordEvent"]>[0]> = {},
	) =>
		store.recordEvent({
			terminalId: CHILD,
			workspaceId: WORKSPACE,
			eventType: "Start",
			agentId: "claude",
			agentSessionId: "session-1",
			launchId: "launch-1",
			occurredAt: time,
			...event,
		});
	const chatReport = (agentSessionId?: string, terminalId = CHILD) =>
		store.recordChatEvent({
			terminalId,
			workspaceId: WORKSPACE,
			eventType: "Start",
			agentId: "claude",
			chatSessionId: "chat-1",
			agentSessionId,
			occurredAt: time,
		});

	const exit = (terminalId = CHILD) => {
		for (const listener of lifecycle) {
			listener({
				eventType: "exit",
				workspaceId: WORKSPACE,
				terminalId,
				exitCode: 1,
				signal: 0,
				occurredAt: T0 + 5,
			});
		}
	};
	/** The host started `from`'s conversation again in the terminal `to`. */
	const resumeInto = (from: string, to: string, agentSessionId: string) => {
		db.insert(schema.terminalAgentBindings)
			.values({
				terminalId: from,
				workspaceId: WORKSPACE,
				agentId: "claude",
				agentSessionId,
				startedAt: T0,
				lastEventAt: T0,
				lastEventType: "Stop",
				endReason: "resumed",
				resumedIntoTerminalId: to,
			})
			.run();
	};

	beforeEach(() => {
		db = drizzle(new Database(":memory:"), {
			schema,
		}) as unknown as HostDb;
		migrate(db as never, {
			migrationsFolder: resolve(import.meta.dir, "../../drizzle"),
		});
		store = new TerminalAgentStore();
		time = T0;
		titles = [];
		announced = [];
		lifecycle = new Set();
		start();
	});

	test("a child goes by its terminal's title, and keeps the last one after it ends", () => {
		launch();
		titles = [{ terminalId: CHILD, title: "✳ Build slice 2" }];
		report();
		expect(lineage().snapshot()).toMatchObject({
			rows: [{ title: "Build slice 2" }],
			agents: [{ title: "Build slice 2" }],
		});
		titles = [];
		exit();
		expect(row()).toMatchObject({ title: "Build slice 2", label: "Claude" });
	});

	test("a launch keeps its parent's ids, and the child's own ids once it reports", () => {
		launch();
		expect(row()).toMatchObject({
			kind: "agent",
			parentHostId: "host-lead",
			parentTerminalId: "terminal-lead",
			parentLaunchId: "launch-lead",
			parentAgentSessionId: "session-lead",
			launchId: null,
			lastSeenAt: null,
			endedAt: null,
		});
		expect(announced).toEqual([WORKSPACE]);
		report();
		expect(row()).toMatchObject({
			agentId: "claude",
			launchId: "launch-1",
			agentSessionId: "session-1",
			lastSeenAt: T0,
		});
	});

	test("an agent that reported before its launch returned is recorded in full", () => {
		report();
		launch();
		expect(row()).toMatchObject({
			launchId: "launch-1",
			agentSessionId: "session-1",
		});
	});

	test("a launch that names its own parent's terminal is not a child", () => {
		launch(LEAD.terminalId);
		expect(row(LEAD.terminalId)).toBeUndefined();
	});

	test("a cleared conversation stays the same child", () => {
		launch();
		report();
		report({ agentSessionId: "session-2" });
		expect(row()).toMatchObject({
			agentSessionId: "session-2",
			endedAt: null,
		});
	});

	test("another agent started by hand in the terminal ends the child", () => {
		launch();
		report();
		time += 1_000;
		report({ launchId: "launch-2", agentSessionId: "session-2" });
		expect(row()).toMatchObject({
			launchId: "launch-1",
			endedAt: T0 + 1_000,
		});
	});

	test("an agent that quits to its shell ends", () => {
		launch();
		report();
		time += 1_000;
		report({ eventType: "Detached" });
		expect(row()?.endedAt).toBe(T0 + 1_000);
	});

	test("an agent that has not reported stays open until its terminal exits", () => {
		launch();
		report({ terminalId: "terminal-other" });
		lineage().snapshot();
		expect(row()?.endedAt).toBeNull();
		exit();
		expect(row()?.endedAt).toBe(T0 + 5);
	});

	test("a terminal that died with no event ends at the next read", () => {
		launch();
		db.update(schema.terminalSessions).set({ status: "disposed" }).run();
		time += 1_000;
		expect(lineage().snapshot().rows).toMatchObject([
			{ id: CHILD, endedAt: T0 + 1_000 },
		]);
	});

	test("a restart ends children that died with the host, at the time last seen", () => {
		launch();
		report();
		time += DAY;
		restart();
		expect(row()?.endedAt).toBe(T0);
	});

	test("a chat that resumes after a restart is the same child again", () => {
		chatReport("session-1");
		lineage().recordAgent(LEAD, WORKSPACE, {
			kind: "chat",
			sessionId: "chat-1",
			terminalId: CHILD,
			label: "Claude",
		});
		restart();
		expect(row()?.endedAt).toBe(T0);
		chatReport();
		expect(row()).toMatchObject({
			endedAt: null,
			agentSessionId: "session-1",
		});
	});

	test("a chat started again in a new terminal is the same child, whatever its old terminal does", () => {
		chatReport();
		lineage().recordAgent(LEAD, WORKSPACE, {
			kind: "chat",
			sessionId: "chat-1",
			terminalId: CHILD,
			label: "Claude",
		});
		restart();
		chatReport(undefined, "terminal-2");
		exit();
		expect(lineage().snapshot().rows).toMatchObject([
			{ id: CHILD, terminalId: "terminal-2", endedAt: null },
		]);
	});

	test.each([
		["its session", "session-1"],
		["a new session, as an agent no one had prompted does", "session-2"],
	])("a terminal agent resumed under %s is the same child", (_, session) => {
		launch();
		report();
		exit();
		restart();
		resumeInto(CHILD, "terminal-2", "session-1");
		report({
			terminalId: "terminal-2",
			launchId: "launch-2",
			agentSessionId: session,
		});
		expect(row()).toMatchObject({ terminalId: "terminal-2", endedAt: null });
	});

	test("a person's agent resumed out of the child's terminal is not the child", () => {
		launch();
		report();
		exit();
		restart();
		resumeInto(CHILD, "terminal-2", "session-by-hand");
		report({
			terminalId: "terminal-2",
			launchId: "launch-2",
			agentSessionId: "session-by-hand",
		});
		expect(row()).toMatchObject({ terminalId: CHILD, endedAt: T0 + 5 });
	});

	test("an agent that first reports long after the launch was started by hand", () => {
		launch();
		time += 5 * 60_000 + 1;
		report();
		expect(row()).toMatchObject({ launchId: null, endedAt: time });
	});

	test("starting drops children that ended over 14 days ago and keeps newer ones", () => {
		launch("terminal-old");
		launch("terminal-new");
		db.update(fleetAgentLineage)
			.set({ endedAt: T0 })
			.where(eq(fleetAgentLineage.id, "terminal-old"))
			.run();
		time = T0 + 14 * DAY + 1;
		restart();
		expect(row("terminal-old")).toBeUndefined();
		expect(row("terminal-new")).toBeDefined();
	});

	test("creating the table twice keeps its rows", () => {
		launch();
		createLineageTable(db);
		expect(row()).toBeDefined();
	});

	test("a snapshot carries live agents without their transcript paths, and resumes", () => {
		launch();
		report();
		store.recordSubagentEvent({
			terminalId: CHILD,
			workspaceId: WORKSPACE,
			eventType: "SubagentStart",
			subagentId: "sub-1",
			agentType: "Explore",
			transcriptPath: "/private/transcript.jsonl",
			occurredAt: Date.now(),
		});
		terminal("terminal-before", "disposed");
		db.insert(schema.terminalAgentBindings)
			.values({
				terminalId: "terminal-before",
				workspaceId: WORKSPACE,
				agentId: "claude",
				startedAt: T0,
				lastEventAt: T0,
				lastEventType: "Stop",
				endReason: "resumed",
				resumedIntoTerminalId: CHILD,
			})
			.run();
		const snapshot = lineage().snapshot();
		expect(snapshot.agents).toMatchObject([
			{
				terminalId: CHILD,
				launchId: "launch-1",
				subagents: [{ id: "sub-1", agentType: "Explore" }],
			},
		]);
		expect(JSON.stringify(snapshot)).not.toContain("transcript");
		expect(snapshot.resumed).toEqual([{ from: "terminal-before", to: CHILD }]);
	});

	describe("a run with no terminal", () => {
		const register = () =>
			lineage().registerRun(LEAD, {
				title: "Slice 2",
				engine: "codex",
				link: "https://example.com/1",
			}).id;

		test("is a child of the agent that registered it, in that agent's workspace", () => {
			const id = register();
			expect(row(id)).toMatchObject({
				kind: "run",
				label: "Slice 2",
				engine: "codex",
				link: "https://example.com/1",
				runStatus: "working",
				workspaceId: "workspace-lead",
				parentTerminalId: "terminal-lead",
				lastSeenAt: T0,
			});
		});

		test("a heartbeat moves only the time last seen, and tells no one", () => {
			const id = register();
			announced = [];
			time += 5_000;
			expect(lineage().updateRun({ id })).toEqual({ ended: false });
			expect(row(id)).toMatchObject({
				runStatus: "working",
				lastSeenAt: T0 + 5_000,
			});
			expect(announced).toEqual([]);
			lineage().updateRun({ id, status: "waiting" });
			expect(row(id)?.runStatus).toBe("waiting");
			expect(announced).toEqual(["workspace-lead"]);
		});

		test("a late update does not reopen a run that ended", () => {
			const id = register();
			lineage().endRun(id, "failed");
			expect(lineage().updateRun({ id, status: "working" })).toEqual({
				ended: true,
			});
			expect(row(id)).toMatchObject({ runStatus: "failed", endedAt: T0 });
		});

		test("a second attempt is a run of its own, and the first one ending late leaves it working", () => {
			const first = register();
			const second = register();
			lineage().endRun(first, "failed");
			expect(row(first)?.runStatus).toBe("failed");
			expect(row(second)).toMatchObject({
				runStatus: "working",
				endedAt: null,
			});
		});

		test("a full host keeps an old run that still reports, and drops newer silent ones as it goes", () => {
			restart({ maxStoredRows: 2, maxSnapshotRows: 1 });
			const reporting = register();
			time += 1_000;
			const silent = register();
			time += 1_000;
			lineage().updateRun({ id: reporting });
			expect(
				lineage()
					.snapshot()
					.rows.map(({ id }) => id),
			).toEqual([reporting]);
			time += 1_000;
			const newest = register();
			expect([reporting, silent, newest].map((id) => !!row(id))).toEqual([
				true,
				false,
				true,
			]);
		});

		test("survives a host restart, and an agent's row is not a run to end", () => {
			const id = register();
			launch();
			restart();
			expect(row(id)?.endedAt).toBeNull();
			expect(() => lineage().endRun(CHILD, "done")).toThrow("No run");
		});
	});
});
