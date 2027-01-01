import type { AppRouter } from "@superset/host-service";
import { agentStatusFromEvent } from "@superset/shared/agent-status";
import type { inferRouterOutputs } from "@trpc/server";
import { collectAgentWork } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/utils/collectAgentWork";

export type LineageSnapshot =
	inferRouterOutputs<AppRouter>["fleetLineage"]["snapshot"];
type LineageRow = LineageSnapshot["rows"][number];
type LiveAgent = LineageSnapshot["agents"][number];

export type AgentTreeHost = {
	hostId: string;
	name: string;
	reachable: boolean;
	/** The last answer, kept while the Mac is unreachable. */
	snapshot?: Pick<LineageSnapshot, "rows" | "agents" | "resumed">;
};

export type AgentTreeStatus =
	| "starting"
	| "waiting"
	| "working"
	| "failed"
	| "ready"
	| "ended"
	| "unknown";

export type AgentTreeRow = {
	key: string;
	parentKey?: string;
	depth: number;
	/** A "run" is work an agent handed to a tool outside Paradev. It has no terminal to open. */
	kind: "agent" | "subagent" | "run";
	name: string;
	/** The agent's id, or what the tool named as doing a run's work. */
	engine?: string;
	link?: string;
	hostId: string;
	hostName: string;
	workspaceId: string;
	workspaceName?: string;
	terminalId?: string;
	chatSessionId?: string;
	subagentId?: string;
	status: AgentTreeStatus;
	startedAtMs: number;
	endedAtMs?: number;
	/** In the workspace on screen. */
	current: boolean;
	reachable: boolean;
	archived: boolean;
	missingParent?: { hostId: string; workspaceId: string };
	canAnswer: boolean;
};

export type AgentTree = {
	rows: AgentTreeRow[];
	/** All that this workspace started, without the row limit. */
	startedRows: AgentTreeRow[];
	/** Agents waiting on a person, hidden ones included. */
	waiting: number;
	working: number;
	/** At work and started from this workspace, hidden ones included, but not its own subagents. */
	started: number;
	hidden: number;
};

export type AgentTreeInput = {
	workspaceId: string;
	hosts: readonly AgentTreeHost[];
	workspaces: ReadonlyMap<string, { name: string; archived: boolean }>;
	hideEndedBefore: number;
	/** A run, or an agent yet to report, last heard of before this is unknown. */
	quietBefore: number;
	maxRows: number;
};

type Node = {
	key: string;
	host: AgentTreeHost;
	live?: LiveAgent;
	row?: LineageRow;
	startedAtMs: number;
	parent?: Node;
	missingParent?: { hostId: string; workspaceId: string };
	children: Node[];
};

/** One agent process that was seen in a terminal, and the node it belongs to. */
type Sighting = AgentIds & { node: Node };

type AgentIds = {
	launchId?: string | null;
	agentSessionId?: string | null;
	chatSessionId?: string | null;
};

const at = (hostId: string, id: string) => `${hostId}:${id}`;

/** Undefined when the ids can neither tie the two together nor tell them apart. */
function sameAgent(a: AgentIds, b: AgentIds): boolean | undefined {
	if (a.launchId && a.launchId === b.launchId) return true;
	if (a.chatSessionId && a.chatSessionId === b.chatSessionId) return true;
	if (a.agentSessionId && b.agentSessionId) {
		return a.agentSessionId === b.agentSessionId;
	}
	return a.launchId && b.launchId ? false : undefined;
}

function collectNodes(hosts: readonly AgentTreeHost[]) {
	const nodes: Node[] = [];
	const sightings = new Map<string, Sighting[]>();
	const liveAt = new Map<string, Node>();
	const bySession = new Map<string, Node>();
	const byChat = new Map<string, Node>();
	const resumedInto = new Map<string, string>();

	const see = (place: string, sighting: Sighting) => {
		const known = sightings.get(place);
		if (known) known.push(sighting);
		else sightings.set(place, [sighting]);
		if (sighting.chatSessionId && !byChat.has(sighting.chatSessionId)) {
			byChat.set(sighting.chatSessionId, sighting.node);
		}
	};
	const add = (node: Node) => {
		nodes.push(node);
		return node;
	};
	const followResumes = (place: string): Node | undefined => {
		const seen = new Set([place]);
		let next = resumedInto.get(place);
		while (next && !seen.has(next)) {
			const live = liveAt.get(next);
			if (live) return live;
			seen.add(next);
			next = resumedInto.get(next);
		}
	};

	for (const { hostId, snapshot } of hosts) {
		for (const { from, to } of snapshot?.resumed ?? []) {
			resumedInto.set(at(hostId, from), at(hostId, to));
		}
	}

	const agents = hosts
		.flatMap((host) =>
			(host.snapshot?.agents ?? []).map((agent) => ({ host, agent })),
		)
		.sort(
			(a, b) =>
				Number(b.host.reachable) - Number(a.host.reachable) ||
				b.agent.startedAt - a.agent.startedAt,
		);
	for (const { host, agent } of agents) {
		const place = at(host.hostId, agent.terminalId);
		// While a session moves it is briefly live in two places. The newer start is
		// the real one, unless it is only the last answer of a Mac that is gone.
		const node =
			(agent.agentSessionId && bySession.get(agent.agentSessionId)) ||
			add({
				key: place,
				host,
				live: agent,
				startedAtMs: agent.startedAt,
				children: [],
			});
		if (agent.agentSessionId) bySession.set(agent.agentSessionId, node);
		liveAt.set(place, node);
		see(place, {
			node,
			launchId: agent.launchId,
			agentSessionId: agent.agentSessionId,
			chatSessionId: agent.chatSessionId,
		});
	}

	const claim = (node: Node, host: AgentTreeHost, row: LineageRow) => {
		if (!node.row) {
			node.row = row;
			node.startedAtMs = row.createdAt;
		}
		for (const id of new Set([row.id, row.terminalId ?? row.id])) {
			see(at(host.hostId, id), {
				node,
				launchId: row.launchId,
				agentSessionId: row.agentSessionId,
				chatSessionId: row.chatSessionId,
			});
		}
	};

	const moved: { host: AgentTreeHost; row: LineageRow }[] = [];
	for (const host of hosts) {
		const agentsHere = new Map(
			host.snapshot?.agents.map((agent) => [agent.terminalId, agent]),
		);
		for (const row of host.snapshot?.rows ?? []) {
			if (row.kind === "run") {
				add({
					key: `${host.hostId}:run:${row.id}`,
					host,
					row,
					startedAtMs: row.createdAt,
					children: [],
				});
				continue;
			}
			const terminalId = row.terminalId ?? row.id;
			const agent = agentsHere.get(terminalId);
			const node = liveAt.get(at(host.hostId, terminalId));
			if (agent && node && (row.endedAt === null || sameAgent(row, agent))) {
				claim(node, host, row);
			} else {
				moved.push({ host, row });
			}
		}
	}

	moved.sort((a, b) => b.row.createdAt - a.row.createdAt);
	for (const { host, row } of moved) {
		const place = at(host.hostId, row.id);
		const node =
			(row.agentSessionId ? bySession.get(row.agentSessionId) : undefined) ??
			add({
				// A later agent in the same terminal has the plain key.
				key: liveAt.has(place)
					? `${place}:${row.launchId ?? row.createdAt}`
					: place,
				host,
				startedAtMs: row.createdAt,
				children: [],
			});
		if (row.agentSessionId && !bySession.has(row.agentSessionId)) {
			bySession.set(row.agentSessionId, node);
		}
		claim(node, host, row);
	}

	const findParent = (row: LineageRow): Node | undefined => {
		const place = at(row.parentHostId, row.parentTerminalId);
		const parent = {
			launchId: row.parentLaunchId,
			agentSessionId: row.parentAgentSessionId,
			chatSessionId: row.parentChatSessionId,
		};
		const here = (sightings.get(place) ?? []).map((sighting) => ({
			node: sighting.node,
			same: sameAgent(parent, sighting),
		}));
		return (
			here.find(({ same }) => same)?.node ??
			(row.parentChatSessionId
				? byChat.get(row.parentChatSessionId)
				: undefined) ??
			followResumes(place) ??
			(row.parentAgentSessionId
				? bySession.get(row.parentAgentSessionId)
				: undefined) ??
			here.find(({ same }) => same === undefined)?.node
		);
	};
	for (const node of nodes) {
		if (!node.row) continue;
		node.parent = findParent(node.row);
		if (!node.parent) {
			node.missingParent = {
				hostId: node.row.parentHostId,
				workspaceId: node.row.parentWorkspaceId,
			};
		}
	}
	return nodes;
}

const byStart = (
	a: { key: string; startedAtMs: number },
	b: { key: string; startedAtMs: number },
) => a.startedAtMs - b.startedAtMs || (a.key < b.key ? -1 : 1);

/** A loop has no top, so its oldest node becomes one. */
function cutLoops(nodes: readonly Node[]): void {
	const settled = new Set<Node>();
	for (const start of nodes) {
		const path: Node[] = [];
		const onPath = new Set<Node>();
		let node: Node | undefined = start;
		while (node && !settled.has(node) && !onPath.has(node)) {
			path.push(node);
			onPath.add(node);
			node = node.parent;
		}
		if (node && onPath.has(node)) {
			const [oldest] = path.slice(path.indexOf(node)).sort(byStart);
			if (oldest) oldest.parent = undefined;
		}
		for (const seen of path) settled.add(seen);
	}
}

const LIVE_STATUS = {
	permission: "waiting",
	working: "working",
	failed: "failed",
	review: "ready",
} as const satisfies Record<string, AgentTreeStatus>;

function statusOf(
	{ host, live, row }: Node,
	quietBefore: number,
): AgentTreeStatus {
	if (!live && row && row.endedAt !== null) {
		return row.runStatus === "failed" ? "failed" : "ended";
	}
	if (!host.reachable) return "unknown";
	if (live) {
		if (live.lastEventType === "Attached") return "starting";
		const status = agentStatusFromEvent(live.lastEventType);
		return status ? LIVE_STATUS[status] : "ready";
	}
	if (row && (row.lastSeenAt ?? row.createdAt) < quietBefore) return "unknown";
	if (row?.kind !== "run") return "starting";
	return row.runStatus === "waiting" ? "waiting" : "working";
}

/** When the work stopped or was last heard of. Undefined for an open agent. */
function overSince({ live, row }: Node): number | undefined {
	if (live || !row) return undefined;
	if (row.endedAt !== null) return row.endedAt;
	return row.kind === "run" ? (row.lastSeenAt ?? row.createdAt) : undefined;
}

type RowTest = (row: AgentTreeRow) => boolean;
const isWaiting: RowTest = (row) => row.status === "waiting";
const isWorking: RowTest = (row) => row.status === "working";

/** Rows go in by the first test they pass, each with its parents, until full. */
function pickRows(
	rows: AgentTreeRow[],
	maxRows: number,
	order: readonly RowTest[],
): AgentTreeRow[] {
	if (rows.length <= maxRows) return rows;
	const byKey = new Map(rows.map((row) => [row.key, row]));
	const picked = new Set<AgentTreeRow>();
	const pick = (row: AgentTreeRow) => {
		const chain: AgentTreeRow[] = [];
		let next: AgentTreeRow | undefined = row;
		while (next && !picked.has(next)) {
			chain.push(next);
			next = next.parentKey ? byKey.get(next.parentKey) : undefined;
		}
		if (picked.size + chain.length > maxRows) return;
		for (const member of chain) picked.add(member);
	};
	for (const first of [...order, () => true]) {
		for (const row of rows) if (first(row)) pick(row);
	}
	return rows.filter((row) => picked.has(row));
}

/** The rows for a small space: the agents open in this workspace with their parents, and up to `others` more. */
export function shortAgentTree(tree: AgentTree, others: number): AgentTree {
	const isOpenHere: RowTest = (row) =>
		row.current && row.kind !== "run" && row.endedAtMs === undefined;
	const byKey = new Map(tree.rows.map((row) => [row.key, row]));
	const own = new Set<AgentTreeRow>();
	for (const row of tree.rows.filter(isOpenHere)) {
		let next: AgentTreeRow | undefined = row;
		while (next && !own.has(next)) {
			own.add(next);
			next = next.parentKey ? byKey.get(next.parentKey) : undefined;
		}
	}
	const rows = pickRows(tree.rows, own.size + others, [
		isOpenHere,
		isWaiting,
		isWorking,
	]);
	return { ...tree, rows, hidden: tree.rows.length - rows.length };
}

/** Whether a row shows time that is still running. */
export function hasRunningClock({ rows }: AgentTree): boolean {
	return rows.some(
		({ status }) => status === "working" || status === "starting",
	);
}

/** Counted for the workspace that started it, whose own subagents are counted apart. */
const isStartedAtWork: RowTest = (row) =>
	!(row.current && row.kind === "subagent") &&
	(isWorking(row) || isWaiting(row));

/** The start of the agent that has run the longest, of those this workspace started and its own subagents. */
export function runningSince(
	{ startedRows }: Pick<AgentTree, "startedRows">,
	subagents: readonly { startedAtMs: number }[],
): number | null {
	const starts = [...startedRows.filter(isStartedAtWork), ...subagents].map(
		({ startedAtMs }) => startedAtMs,
	);
	return starts.length > 0 ? Math.min(...starts) : null;
}

/** What agents in this workspace started, themselves or through another, with depths from there. */
function startedBy(
	rows: readonly AgentTreeRow[],
	workspaceId: string,
): AgentTreeRow[] {
	const byKey = new Map(rows.map((row) => [row.key, row]));
	const depths = new Map<string, number>();
	return rows.flatMap((row) => {
		const parent = row.parentKey ? byKey.get(row.parentKey) : undefined;
		const above = parent && depths.get(parent.key);
		const isFirst =
			(parent?.current && parent.kind === "agent") ||
			row.missingParent?.workspaceId === workspaceId;
		if (above === undefined && !isFirst) return [];
		const depth = above === undefined ? 0 : above + 1;
		depths.set(row.key, depth);
		return [{ ...row, depth }];
	});
}

/**
 * Every agent wave that touches one workspace, as rows in drawing order: each
 * parent before its children, siblings by start so a status never moves a row.
 */
export function buildAgentTree({
	workspaceId,
	hosts,
	workspaces,
	hideEndedBefore,
	quietBefore,
	maxRows,
}: AgentTreeInput): AgentTree {
	const nodes = collectNodes(hosts);
	cutLoops(nodes);
	for (const node of nodes) node.parent?.children.push(node);

	const kept = new Set<Node>();
	for (const node of nodes) {
		if ((overSince(node) ?? hideEndedBefore) < hideEndedBefore) continue;
		let next: Node | undefined = node;
		while (next && !kept.has(next)) {
			kept.add(next);
			next = next.parent;
		}
	}

	const roots = new Set<Node>();
	for (const node of kept) {
		let top = node;
		while (top.parent) top = top.parent;
		const nodeWorkspace = (node.live ?? node.row)?.workspaceId;
		// A lead that quit leaves no node, but its workspace still shows its wave.
		if (
			nodeWorkspace === workspaceId ||
			node.missingParent?.workspaceId === workspaceId
		) {
			roots.add(top);
		}
	}

	const agentsIn = new Map<string, number>();
	for (const { live, row } of kept) {
		const id = row?.kind === "run" ? undefined : (live ?? row)?.workspaceId;
		if (id) agentsIn.set(id, (agentsIn.get(id) ?? 0) + 1);
	}

	const rows: AgentTreeRow[] = [];
	const draw = (node: Node, depth: number) => {
		const { host, live, row } = node;
		const latest = live ?? row;
		if (!latest) return;
		const isRun = row?.kind === "run";
		const workspace = workspaces.get(latest.workspaceId);
		const shared = {
			hostId: host.hostId,
			hostName: host.name,
			workspaceId: latest.workspaceId,
			workspaceName: workspace?.name,
			current: latest.workspaceId === workspaceId,
			reachable: host.reachable,
			archived: workspace?.archived ?? false,
		};
		const terminalId = live?.terminalId ?? row?.terminalId ?? undefined;
		rows.push({
			...shared,
			key: node.key,
			parentKey: node.parent?.key,
			depth,
			kind: isRun ? "run" : "agent",
			// A person named the workspace, so it says more than the agent's own title.
			name:
				(!isRun && agentsIn.get(latest.workspaceId) === 1
					? workspace?.name
					: undefined) ??
				live?.title ??
				row?.title ??
				row?.label ??
				live?.agentId ??
				"",
			engine: (isRun ? row.engine : (live ?? row)?.agentId) ?? undefined,
			link: row?.link ?? undefined,
			terminalId,
			chatSessionId: live?.chatSessionId ?? row?.chatSessionId ?? undefined,
			status: statusOf(node, quietBefore),
			startedAtMs: node.startedAtMs,
			endedAtMs: live ? undefined : (row?.endedAt ?? undefined),
			missingParent: node.missingParent,
			canAnswer: live !== undefined && host.reachable && !shared.archived,
		});

		const subagents = live ? collectAgentWork([live]).subagents : [];
		const asking = new Set(
			live?.subagents
				?.filter((subagent) => subagent.awaitingPermissionSince !== undefined)
				.map((subagent) => subagent.id),
		);
		const below = [
			...node.children
				.filter((child) => kept.has(child))
				.map((child) => ({
					key: child.key,
					startedAtMs: child.startedAtMs,
					draw: () => draw(child, depth + 1),
				})),
			...subagents.map((subagent) => ({
				key: `${node.key}:${subagent.taskId}`,
				startedAtMs: subagent.startedAtMs,
				draw: () =>
					rows.push({
						...shared,
						key: `${node.key}:${subagent.taskId}`,
						parentKey: node.key,
						depth: depth + 1,
						kind: "subagent",
						name: subagent.name,
						terminalId,
						chatSessionId: live?.chatSessionId,
						subagentId: subagent.taskId,
						status: !host.reachable
							? "unknown"
							: asking.has(subagent.taskId)
								? "waiting"
								: "working",
						startedAtMs: subagent.startedAtMs,
						canAnswer: false,
					}),
			})),
		].sort(byStart);
		for (const item of below) item.draw();
	};
	for (const root of [...roots].sort(byStart)) draw(root, 0);
	const startedRows = startedBy(rows, workspaceId);

	const waiting = new Set(
		rows.filter((row) => row.status === "waiting").map((row) => row.key),
	);
	const picked = pickRows(rows, maxRows, [
		isWaiting,
		(row) => row.current,
		isWorking,
	]);
	return {
		rows: picked,
		// A subagent's question also shows on its agent. It is one question.
		waiting: rows.filter(
			(row) =>
				waiting.has(row.key) &&
				!(row.kind === "subagent" && waiting.has(row.parentKey ?? "")),
		).length,
		working: rows.filter((row) => row.status === "working").length,
		startedRows,
		started: startedRows.filter(isStartedAtWork).length,
		hidden: rows.length - picked.length,
	};
}
