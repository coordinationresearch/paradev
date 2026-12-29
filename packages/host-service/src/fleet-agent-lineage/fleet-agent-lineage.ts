import { AsyncLocalStorage } from "node:async_hooks";
import {
	decodeStartedBy,
	FLEET_STARTED_BY_HEADER,
	type StartedBy,
} from "@superset/shared/fleet-agent-lineage";
import { TRPCError } from "@trpc/server";
import {
	and,
	asc,
	desc,
	eq,
	isNull,
	lt,
	notInArray,
	or,
	sql,
} from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import type { HostDb } from "../db/index.ts";
import { terminalAgentBindings, terminalSessions } from "../db/schema.ts";
import type { EventBus } from "../events/index.ts";
import type {
	TerminalAgentBinding,
	TerminalAgentStore,
} from "../terminal-agents/index.ts";
import { cleanTitle } from "../trpc/router/panes/add-pane-details.ts";
import type { HostServiceContext } from "../types.ts";
import {
	createLineageTable,
	fleetAgentLineage,
	type LineageRow,
	type LineageRunStatus,
} from "./table.ts";

const DAY_MS = 24 * 60 * 60_000;
const RETENTION_MS = 14 * DAY_MS;
const MAX_STORED_ROWS = 2_000;
const MAX_SNAPSHOT_ROWS = 500;
const SEEN_WRITE_INTERVAL_MS = 60_000;
const CHAT_START_GRACE_MS = 60_000;
/** An agent that first reports later than this was started by hand in a dead child's shell. */
const FIRST_REPORT_MS = 5 * 60_000;
/** A run that stopped reporting stays open, so only its last sign of life can rank it. */
const LIVELIEST_FIRST = [
	desc(
		sql`${fleetAgentLineage.kind} = 'agent' AND ${fleetAgentLineage.endedAt} IS NULL`,
	),
	desc(
		sql`COALESCE(${fleetAgentLineage.endedAt}, ${fleetAgentLineage.lastSeenAt}, ${fleetAgentLineage.createdAt})`,
	),
];

export interface AgentLineageOptions {
	db: HostDb;
	eventBus: Pick<
		EventBus,
		"onTerminalLifecycle" | "broadcastAgentBindingsChanged"
	>;
	terminalAgentStore: TerminalAgentStore;
	terminalTitles?: () => { terminalId: string; title: string | null }[];
	now?: () => number;
	maxStoredRows?: number;
	maxSnapshotRows?: number;
}

type StartedAgent =
	| {
			kind: "terminal";
			/** The terminal's id: a launch reports it as its session. */
			sessionId: string;
			label: string;
			chatSessionId?: string;
			chatAgentId?: string;
	  }
	| { kind: "chat"; sessionId: string; terminalId: string; label: string };

export interface LineageRunInput {
	title: string;
	engine: string;
	link?: string;
	status?: Extract<LineageRunStatus, "working" | "waiting">;
	workspaceId?: string;
}

export interface LineageRunUpdate {
	id: string;
	title?: string;
	link?: string;
	status?: Extract<LineageRunStatus, "working" | "waiting">;
}

const requestStartedBy = new AsyncLocalStorage<StartedBy>();

export const readStartedBy: MiddlewareHandler = (c, next) => {
	const startedBy = decodeStartedBy(c.req.header(FLEET_STARTED_BY_HEADER));
	return startedBy ? requestStartedBy.run(startedBy, next) : next();
};

const parentColumns = (parent: StartedBy) => ({
	parentHostId: parent.hostId,
	parentWorkspaceId: parent.workspaceId,
	parentTerminalId: parent.terminalId,
	parentAgentId: parent.agentId ?? null,
	parentLaunchId: parent.launchId ?? null,
	parentAgentSessionId: parent.agentSessionId ?? null,
	parentChatSessionId: parent.chatSessionId ?? null,
});

/** Null when the ids on record can neither tie the agent to the row nor rule it out. */
function matchesRow(
	row: LineageRow,
	live: TerminalAgentBinding,
): boolean | null {
	if (row.launchId && row.launchId === live.launchId) return true;
	if (row.chatSessionId && row.chatSessionId === live.chatSessionId) {
		return true;
	}
	if (row.agentSessionId && live.agentSessionId) {
		return row.agentSessionId === live.agentSessionId;
	}
	if (row.launchId && live.launchId) return false;
	if (row.agentId && row.agentId !== live.agentId) return false;
	return null;
}

export class AgentLineage {
	private readonly db: HostDb;
	private readonly eventBus: AgentLineageOptions["eventBus"];
	private readonly store: TerminalAgentStore;
	private readonly terminalTitles: NonNullable<
		AgentLineageOptions["terminalTitles"]
	>;
	private readonly now: () => number;
	private readonly maxStoredRows: number;
	private readonly maxSnapshotRows: number;
	/** Every workspace with an agent row, so other workspaces' agents cost no query. */
	private readonly workspaceIds: Set<string>;

	constructor({
		db,
		eventBus,
		terminalAgentStore,
		terminalTitles = () => [],
		now = Date.now,
		maxStoredRows = MAX_STORED_ROWS,
		maxSnapshotRows = MAX_SNAPSHOT_ROWS,
	}: AgentLineageOptions) {
		this.db = db;
		this.eventBus = eventBus;
		this.store = terminalAgentStore;
		this.terminalTitles = terminalTitles;
		this.now = now;
		this.maxStoredRows = maxStoredRows;
		this.maxSnapshotRows = maxSnapshotRows;
		createLineageTable(db);
		this.prune();
		this.reconcileAll((row) => row.lastSeenAt ?? row.createdAt);
		this.workspaceIds = new Set(
			db
				.selectDistinct({ id: fleetAgentLineage.workspaceId })
				.from(fleetAgentLineage)
				.where(eq(fleetAgentLineage.kind, "agent"))
				.all()
				.map((row) => row.id),
		);
	}

	recordAgent(
		parent: StartedBy,
		workspaceId: string,
		agent: StartedAgent,
	): void {
		const child =
			agent.kind === "chat"
				? { id: agent.terminalId, chatSessionId: agent.sessionId }
				: {
						id: agent.sessionId,
						chatSessionId: agent.chatSessionId,
						agentId: agent.chatAgentId,
					};
		if (child.id === parent.terminalId) return;
		this.insert({
			...child,
			terminalId: child.id,
			kind: "agent",
			workspaceId,
			label: agent.label,
			...parentColumns(parent),
			createdAt: this.now(),
		});
		this.workspaceIds.add(workspaceId);
		this.reconcileWorkspace(workspaceId);
		this.announce(workspaceId);
	}

	registerRun(parent: StartedBy, input: LineageRunInput): { id: string } {
		const id = crypto.randomUUID();
		const workspaceId = input.workspaceId ?? parent.workspaceId;
		this.insert({
			id,
			kind: "run",
			workspaceId,
			label: input.title,
			engine: input.engine,
			link: input.link ?? null,
			runStatus: input.status ?? "working",
			...parentColumns(parent),
			createdAt: this.now(),
			lastSeenAt: this.now(),
		});
		this.announce(workspaceId);
		return { id };
	}

	/** An update that names only the id says the run is still alive. */
	updateRun({ id, title, link, status }: LineageRunUpdate): { ended: boolean } {
		const run = this.requireRun(id);
		if (run.endedAt !== null) return { ended: true };
		const changes = {
			...(title !== undefined && title !== run.label ? { label: title } : {}),
			...(link !== undefined && link !== run.link ? { link } : {}),
			...(status !== undefined && status !== run.runStatus
				? { runStatus: status }
				: {}),
		};
		this.set(id, { ...changes, lastSeenAt: this.now() });
		if (Object.keys(changes).length > 0) this.announce(run.workspaceId);
		return { ended: false };
	}

	endRun(
		id: string,
		status: Extract<LineageRunStatus, "done" | "failed">,
	): { ended: boolean } {
		const run = this.requireRun(id);
		if (run.endedAt === null) {
			const now = this.now();
			this.set(id, { runStatus: status, lastSeenAt: now, endedAt: now });
			this.announce(run.workspaceId);
		}
		return { ended: true };
	}

	reconcileWorkspace(workspaceId: string): void {
		if (!this.workspaceIds.has(workspaceId)) return;
		const lost = this.follow(
			this.agentRows(workspaceId),
			this.store.listByWorkspace(workspaceId),
		);
		// One that never reported may still be starting. The next snapshot settles it.
		for (const row of lost) {
			if (row.lastSeenAt !== null) this.set(row.id, { endedAt: this.now() });
		}
	}

	endTerminal(terminalId: string, occurredAt: number): void {
		this.db
			.update(fleetAgentLineage)
			.set({ endedAt: occurredAt })
			.where(
				and(
					eq(fleetAgentLineage.terminalId, terminalId),
					eq(fleetAgentLineage.kind, "agent"),
					isNull(fleetAgentLineage.endedAt),
				),
			)
			.run();
	}

	snapshot() {
		// Some terminals die with no event, such as one the reaper removes.
		this.reconcileAll(this.now);
		const titles = this.titles();
		return {
			rows: this.db
				.select()
				.from(fleetAgentLineage)
				.orderBy(...LIVELIEST_FIRST)
				.limit(this.maxSnapshotRows)
				.all(),
			agents: this.store.list().map((agent) => ({
				terminalId: agent.terminalId,
				workspaceId: agent.workspaceId,
				agentId: agent.agentId,
				definitionId: agent.definitionId,
				title: titles.get(agent.terminalId),
				launchId: agent.launchId,
				agentSessionId: agent.agentSessionId,
				chatSessionId: agent.chatSessionId,
				startedAt: agent.startedAt,
				lastEventAt: agent.lastEventAt,
				lastEventType: agent.lastEventType,
				backgroundTasks: agent.backgroundTasks,
				subagents: agent.subagents?.map(
					({ transcriptPath: _transcriptPath, ...subagent }) => subagent,
				),
			})),
			resumed: this.resumed(),
		};
	}

	private titles(): Map<string, string | undefined> {
		return new Map(
			this.terminalTitles().map(({ terminalId, title }) => [
				terminalId,
				cleanTitle(title) ?? undefined,
			]),
		);
	}

	private resumed(): { from: string; to: string }[] {
		return this.resumes().map(({ from, to }) => ({ from, to }));
	}

	private resumes() {
		return this.db
			.select({
				from: terminalAgentBindings.terminalId,
				to: terminalAgentBindings.resumedIntoTerminalId,
				agentSessionId: terminalAgentBindings.agentSessionId,
			})
			.from(terminalAgentBindings)
			.where(eq(terminalAgentBindings.endReason, "resumed"))
			.all()
			.flatMap(({ to, ...resume }) => (to ? [{ ...resume, to }] : []));
	}

	/** Oldest first, so when two rows fit one agent the older keeps it. */
	private agentRows(workspaceId?: string): LineageRow[] {
		return this.db
			.select()
			.from(fleetAgentLineage)
			.where(
				and(
					eq(fleetAgentLineage.kind, "agent"),
					workspaceId
						? eq(fleetAgentLineage.workspaceId, workspaceId)
						: undefined,
				),
			)
			.orderBy(asc(fleetAgentLineage.createdAt))
			.all();
	}

	/**
	 * Ties each row to the agent that carries its conversation now, in whichever
	 * terminal that is. Ends a row whose terminal another agent took over, and
	 * returns the open rows with no agent.
	 */
	private follow(
		rows: LineageRow[],
		agents: TerminalAgentBinding[],
	): LineageRow[] {
		if (rows.length === 0) return [];
		const byTerminal = new Map(
			agents.map((agent) => [agent.terminalId, agent]),
		);
		const byChat = new Map(agents.map((agent) => [agent.chatSessionId, agent]));
		const bySession = new Map(
			agents.map((agent) => [agent.agentSessionId, agent]),
		);
		const resumes = new Map(
			this.resumes().map((resume) => [resume.from, resume]),
		);
		const titles = this.titles();
		const taken = new Set<TerminalAgentBinding>();
		const lost: LineageRow[] = [];
		for (const row of rows) {
			const terminalId = row.terminalId ?? row.id;
			const here = byTerminal.get(terminalId);
			const resume = resumes.get(terminalId);
			const agent = [
				here && this.stillRuns(row, here) ? here : undefined,
				row.chatSessionId ? byChat.get(row.chatSessionId) : undefined,
				row.agentSessionId ? bySession.get(row.agentSessionId) : undefined,
				// An agent no one had prompted resumes under a new session id.
				row.agentSessionId && resume?.agentSessionId === row.agentSessionId
					? byTerminal.get(resume.to)
					: undefined,
			].find((candidate) => candidate && !taken.has(candidate));
			if (agent) {
				taken.add(agent);
				this.see(row, agent, titles.get(agent.terminalId));
			} else if (row.endedAt === null) {
				if (here) this.set(row.id, { endedAt: this.now() });
				else lost.push(row);
			}
		}
		return lost;
	}

	private stillRuns(row: LineageRow, here: TerminalAgentBinding): boolean {
		return (
			matchesRow(row, here) ??
			(row.endedAt === null &&
				(row.lastSeenAt !== null ||
					here.startedAt - row.createdAt <= FIRST_REPORT_MS))
		);
	}

	private see(
		row: LineageRow,
		agent: TerminalAgentBinding,
		title: string | undefined,
	): void {
		const next = {
			title: title ?? row.title,
			terminalId: agent.terminalId,
			launchId: agent.launchId ?? row.launchId,
			agentSessionId: agent.agentSessionId ?? row.agentSessionId,
			chatSessionId: agent.chatSessionId ?? row.chatSessionId,
			agentId: agent.agentId,
			endedAt: null,
		};
		const changed = (Object.keys(next) as (keyof typeof next)[]).some(
			(key) => next[key] !== row[key],
		);
		const now = this.now();
		if (!changed && now - (row.lastSeenAt ?? 0) < SEEN_WRITE_INTERVAL_MS) {
			return;
		}
		this.set(row.id, { ...next, lastSeenAt: now });
	}

	private reconcileAll(endedAt: (row: LineageRow) => number): void {
		const lost = this.follow(this.agentRows(), this.store.list());
		if (lost.length === 0) return;
		const activeTerminals = new Set(
			this.db
				.select({ id: terminalSessions.id })
				.from(terminalSessions)
				.where(eq(terminalSessions.status, "active"))
				.all()
				.map((terminal) => terminal.id),
		);
		for (const row of lost) {
			const starting =
				row.lastSeenAt === null &&
				(row.chatSessionId
					? this.now() - row.createdAt < CHAT_START_GRACE_MS
					: activeTerminals.has(row.terminalId ?? row.id));
			if (!starting) this.set(row.id, { endedAt: endedAt(row) });
		}
	}

	private prune(): void {
		const cutoff = this.now() - RETENTION_MS;
		this.db
			.delete(fleetAgentLineage)
			.where(
				or(
					lt(fleetAgentLineage.endedAt, cutoff),
					and(
						eq(fleetAgentLineage.kind, "run"),
						lt(fleetAgentLineage.lastSeenAt, cutoff),
					),
				),
			)
			.run();
		this.db
			.delete(fleetAgentLineage)
			.where(
				notInArray(
					fleetAgentLineage.id,
					this.db
						.select({ id: fleetAgentLineage.id })
						.from(fleetAgentLineage)
						.orderBy(...LIVELIEST_FIRST)
						.limit(this.maxStoredRows),
				),
			)
			.run();
	}

	private requireRun(id: string): LineageRow {
		const run = this.db
			.select()
			.from(fleetAgentLineage)
			.where(
				and(eq(fleetAgentLineage.id, id), eq(fleetAgentLineage.kind, "run")),
			)
			.get();
		if (run) return run;
		throw new TRPCError({
			code: "NOT_FOUND",
			message: `No run ${id} is registered on this host.`,
		});
	}

	private insert(row: typeof fleetAgentLineage.$inferInsert): void {
		this.db.insert(fleetAgentLineage).values(row).onConflictDoNothing().run();
		this.prune();
	}

	private set(id: string, changes: Partial<LineageRow>): void {
		this.db
			.update(fleetAgentLineage)
			.set(changes)
			.where(eq(fleetAgentLineage.id, id))
			.run();
	}

	private announce(workspaceId: string): void {
		this.eventBus.broadcastAgentBindingsChanged({
			workspaceId,
			occurredAt: this.now(),
		});
	}
}

/** Contexts are built in many places upstream, so the lineage is found by the db each one carries. */
const lineageByDb = new WeakMap<HostDb, AgentLineage>();

const warn = (error: unknown) =>
	console.warn(
		"[fleet] agent lineage failed:",
		error instanceof Error ? error.message : error,
	);

/** Returns a stop. The host runs the same without lineage, so nothing here throws. */
export function startAgentLineage(options: AgentLineageOptions): () => void {
	try {
		const lineage = new AgentLineage(options);
		lineageByDb.set(options.db, lineage);
		const onChange = (workspaceId: string) => {
			try {
				lineage.reconcileWorkspace(workspaceId);
			} catch (error) {
				warn(error);
			}
		};
		options.terminalAgentStore.on("change", onChange);
		const stopLifecycle = options.eventBus.onTerminalLifecycle((event) => {
			if (event.eventType !== "exit") return;
			try {
				lineage.endTerminal(event.terminalId, event.occurredAt);
			} catch (error) {
				warn(error);
			}
		});
		return () => {
			options.terminalAgentStore.off("change", onChange);
			stopLifecycle();
			lineageByDb.delete(options.db);
		};
	} catch (error) {
		warn(error);
		return () => {};
	}
}

/** Records an agent that just started, when another agent's request asked for it. */
export function recordStartedBy(
	ctx: Pick<HostServiceContext, "db">,
	workspaceId: string,
	agent: StartedAgent,
): void {
	const parent = requestStartedBy.getStore();
	if (!parent) return;
	try {
		lineageByDb.get(ctx.db)?.recordAgent(parent, workspaceId, agent);
	} catch (error) {
		warn(error);
	}
}

export function requireLineage(
	ctx: Pick<HostServiceContext, "db">,
): AgentLineage {
	const lineage = lineageByDb.get(ctx.db);
	if (lineage) return lineage;
	throw new TRPCError({
		code: "PRECONDITION_FAILED",
		message: "This host is not recording which agent started which.",
	});
}

export function requireStartedBy(): StartedBy {
	const parent = requestStartedBy.getStore();
	if (parent) return parent;
	throw new TRPCError({
		code: "BAD_REQUEST",
		message: "Only an agent running in a Paradev terminal can register a run.",
	});
}
