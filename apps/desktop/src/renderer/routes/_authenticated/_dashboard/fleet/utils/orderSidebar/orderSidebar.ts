import type {
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { goneLast, idsOnGoneMacs } from "../goneMacs";
import {
	folderNameStage,
	readName,
	STAGE_ICON,
	type Stage,
	stageFolderName,
	tagWaitMs,
} from "../queue";

/** A folder the stage hook files workspaces into, or the user's Pinned folder. */
export type FolderStage = Stage | "pinned";

/**
 * The one folder order in every project, with Peek
 * above Review as the user drags it in every project, and
 * Scheduled after Running.
 */
export const FOLDER_ORDER: readonly FolderStage[] = [
	"pinned",
	"quick",
	"grill",
	"peek",
	"review",
	"done",
	"running",
	"scheduled",
	"later",
];
export const FOLDER_ICON: Record<FolderStage, string> = {
	...STAGE_ICON,
	pinned: "📌",
};
/** A folder's name as the stage hook writes it. */
export const folderName = (stage: FolderStage): string =>
	stage === "pinned" ? "📌 pinned" : stageFolderName(stage);
/** Folders whose rows wait on the user: marked rows, then the newest. */
const WAITS: ReadonlySet<FolderStage> = new Set(["quick", "grill", "review"]);
const bare = (text: string) => text.replace(/️/gu, "");

/**
 * The stage a folder stands for, by the hook's rule: its first word is a
 * stage icon. 🕒 and ⏸ count only as "🕒 scheduled" and "⏸ standby", so a
 * folder the user named "⏸ paused" stays the user's.
 */
export function folderStage(name: string): FolderStage | null {
	if (bare(name.trim().toLowerCase()) === "📌 pinned") return "pinned";
	return folderNameStage(name);
}

/**
 * The company's standing sessions, one per workstream, in one folder above
 * Pinned. To the stage hook it's a folder of the user's own, so
 * a row stays in it and shows its stage as an icon.
 */
export const WORKSTREAMS_FOLDER = "🧭 workstreams";

/**
 * The workstreams' order, by the emoji each session's name starts with once
 * its mark and stage icon are off. The list is the brain repo's
 * `company/areas.md`: change both together.
 */
export const WORKSTREAM_ORDER: readonly string[] = [
	"🎯", // Strategy & goals
	"🔭", // Market research
	"🎨", // Product & design
	"🛠️", // Engineering
	"📣", // Go to market
	"🤑", // Fundraising
	"👥", // Team & hiring
	"⚖️", // Legal
	"🏦", // Finance & ops
];
const WORKSTREAM_RANK = new Map(
	WORKSTREAM_ORDER.map((icon, index) => [bare(icon), index]),
);

function isWorkstreams(name: string): boolean {
	return bare(name.trim().toLowerCase()) === bare(WORKSTREAMS_FOLDER);
}

function workstreamRank(workspace: DashboardSidebarWorkspace): number {
	const icon = bare(readName(workspace.name).title).split(/\s+/u)[0] ?? "";
	return WORKSTREAM_RANK.get(icon) ?? WORKSTREAM_ORDER.length;
}

function folderRank(name: string): number {
	if (isWorkstreams(name)) return -1;
	const stage = folderStage(name);
	return stage === null ? FOLDER_ORDER.length : FOLDER_ORDER.indexOf(stage);
}

function markRank(priority: string | null): number {
	return priority === "urgent" ? 0 : priority === "high" ? 1 : 2;
}

const SPAN_MINUTES = { m: 1, h: 60, d: 1440 } as const;

/** "40m", "1h15m", "1.5h", "2d" in minutes. */
function spanMinutes(span: string): number | null {
	const match = /^(\d+(?:\.\d)?)([mhd])(?:(\d+)m)?$/u.exec(span);
	if (!match) return null;
	const unit = SPAN_MINUTES[match[2] as keyof typeof SPAN_MINUTES];
	return Number(match[1]) * unit + Number(match[3] ?? 0);
}

/** Minutes from now to a 12-hour "7:45" with no AM or PM, read as the nearest one up to 4 hours past. */
function clockMinutes(clock: string, now: number): number | null {
	const match = /^(\d{1,2}):(\d{2})$/u.exec(clock);
	if (!match) return null;
	const date = new Date(now);
	const nowMinutes = (date.getHours() % 12) * 60 + date.getMinutes();
	const due = (Number(match[1]) % 12) * 60 + Number(match[2]);
	const ahead = (((due - nowMinutes) % 720) + 720) % 720;
	return ahead >= 480 ? ahead - 720 : ahead;
}

/**
 * Minutes left on the hook's countdown, negative once late: "🟢 12m" is 12,
 * "due now" 0, "🔴 8m late" -8, and an older name's bare "2:10" counts to
 * 2:10. Null for a tag that counts no time down ("⏳ 40m", "⚠️ limit").
 */
export function countdownMinutes(tag: string, now: number): number | null {
	const dot = /^(?:🟢|🟠|🔴)\s+(.+?)(?:\s+·\s+done\s+~\S+)?$/u.exec(tag);
	if (!dot) return clockMinutes(tag, now);
	const when = dot[1] as string;
	if (when === "due now") return 0;
	const late = when.endsWith(" late");
	const minutes = spanMinutes(late ? when.slice(0, -5) : when);
	return minutes === null ? null : late ? -minutes : minutes;
}

/** Minutes from now to the run's "· done ~7:45", or null without one. */
export function finishMinutes(tag: string, now: number): number | null {
	const done = /\s+·\s+done\s+~(\S+)$/u.exec(tag);
	return done ? clockMinutes(done[1] as string, now) : null;
}

interface Keyed<T> {
	workspace: T;
	index: number;
	keys: number[];
}

/** Sorts by each row's keys in turn, lowest first; ties keep drag order. */
function sortRows<T extends DashboardSidebarWorkspace>(
	workspaces: T[],
	keysOf: (workspace: T) => number[],
): T[] {
	const keyed: Keyed<T>[] = workspaces.map((workspace, index) => ({
		workspace,
		index,
		keys: keysOf(workspace),
	}));
	keyed.sort((a, b) => {
		for (let i = 0; i < a.keys.length; i++) {
			const diff = (a.keys[i] as number) - (b.keys[i] as number);
			if (diff !== 0) return diff;
		}
		return a.index - b.index;
	});
	return keyed.every((entry, index) => entry.index === index)
		? workspaces
		: keyed.map((entry) => entry.workspace);
}

const LAST = Number.POSITIVE_INFINITY;

/**
 * When a row's agent stopped, epoch ms: the hook's "⏳ 40m" since it did, else
 * its last event, since the hook writes no tag in the first minute.
 */
function stoppedAt(workspace: DashboardSidebarWorkspace, now: number): number {
	const wait = tagWaitMs(readName(workspace.name).tag);
	if (wait !== null) return now - wait;
	return workspace.lastActivityAt ?? workspace.updatedAt.getTime();
}

/**
 * Each stage folder's row order. Quick, Grill and Review: marked rows (🚨,
 * then ⭐), then the newest, since its prompt cache may still be warm.
 * Peek: marked rows, then the soonest countdown.
 * Running: the soonest "done ~H:MM", then rows without one by
 * their countdown. Scheduled: the soonest to wake, then rows with no time.
 * Done: the newest first. Ties keep drag order.
 */
export function orderRows<T extends DashboardSidebarWorkspace>(
	stage: FolderStage,
	workspaces: T[],
	now: number,
): T[] {
	if (WAITS.has(stage)) {
		return sortRows(workspaces, (workspace) => {
			const name = readName(workspace.name);
			return [markRank(name.priority), -stoppedAt(workspace, now)];
		});
	}
	if (stage === "peek") {
		return sortRows(workspaces, (workspace) => {
			const name = readName(workspace.name);
			return [markRank(name.priority), countdownMinutes(name.tag, now) ?? LAST];
		});
	}
	if (stage === "running") {
		return sortRows(workspaces, (workspace) => {
			const { tag } = readName(workspace.name);
			const finish = finishMinutes(tag, now);
			return finish === null
				? [1, countdownMinutes(tag, now) ?? LAST]
				: [0, finish];
		});
	}
	if (stage === "scheduled") {
		return sortRows(workspaces, (workspace) => [
			countdownMinutes(readName(workspace.name).tag, now) ?? LAST,
		]);
	}
	if (stage === "done") {
		return sortRows(workspaces, (workspace) => [-stoppedAt(workspace, now)]);
	}
	return workspaces;
}

function orderFolderRows(
	child: DashboardSidebarProjectChild,
	now: number,
	gone: ReadonlySet<string>,
): DashboardSidebarProjectChild {
	if (child.type !== "section") return child;
	const { name, workspaces: rows } = child.section;
	const stage = folderStage(name);
	if (!stage && !isWorkstreams(name)) return child;
	const sorted = stage
		? orderRows(stage, rows, now)
		: sortRows(rows, (workspace) => [workstreamRank(workspace)]);
	const workspaces =
		stage && stage !== "pinned"
			? goneLast(sorted, idsOnGoneMacs(rows, gone))
			: sorted;
	return workspaces.every((workspace, index) => workspace === rows[index])
		? child
		: { ...child, section: { ...child.section, workspaces } };
}

/**
 * Folders move among the places folders hold: Workstreams, stage folders in
 * `FOLDER_ORDER`, then the user's own folders in drag order. Loose rows keep their
 * places. A gone Mac's sessions go last in a stage folder;
 * Pinned, Workstreams and the user's own folders keep their order.
 */
function orderChildren(
	children: DashboardSidebarProjectChild[],
	now: number,
	gone: ReadonlySet<string>,
): DashboardSidebarProjectChild[] {
	const slots: number[] = [];
	const folders: { child: DashboardSidebarProjectChild; rank: number }[] = [];
	children.forEach((child, index) => {
		if (child.type !== "section") return;
		slots.push(index);
		folders.push({ child, rank: folderRank(child.section.name) });
	});
	if (slots.length === 0) return children;
	// Array.prototype.sort is stable, so equal ranks keep drag order.
	const sorted = [...folders].sort((a, b) => a.rank - b.rank);
	const next = [...children];
	sorted.forEach((folder, index) => {
		next[slots[index] as number] = orderFolderRows(folder.child, now, gone);
	});
	return next.every((child, index) => child === children[index])
		? children
		: next;
}

/**
 * The fork's manual order: the same shape as `sortDashboardSidebarProjects`,
 * and the same objects back when nothing moves, so memoized rows keep their
 * identity. Ordering its output again gives the same output. `now` reads the
 * clock times in names ("done ~7:45").
 */
export function orderFleetSidebar(
	projects: DashboardSidebarProject[],
	now: number = Date.now(),
	gone: ReadonlySet<string> = new Set(),
): DashboardSidebarProject[] {
	let changed = false;
	const next = projects.map((project) => {
		const children = orderChildren(project.children, now, gone);
		if (children === project.children) return project;
		changed = true;
		return { ...project, children };
	});
	return changed ? next : projects;
}

/** Every project workspace in the order the sidebar shows it, folded rows included. */
export function fleetWorkspaceIds(
	projects: readonly DashboardSidebarProject[],
): string[] {
	return projects.flatMap((project) =>
		project.children.flatMap((child) =>
			child.type === "workspace"
				? [child.workspace.id]
				: child.section.workspaces.map((workspace) => workspace.id),
		),
	);
}

/**
 * `ids` with the workspaces the sidebar shows put in its order, each id the
 * sidebar doesn't show kept in its place. Closing a session lands on the row
 * next to it on screen, not its neighbor in drag order, which the fork's
 * folder order and row sort can put anywhere.
 */
export function followShownOrder(
	ids: readonly string[],
	shown: readonly string[] | null,
): string[] {
	if (!shown) return [...ids];
	const rank = new Map(shown.map((id, index) => [id, index]));
	const known = ids.filter((id) => rank.has(id));
	known.sort((a, b) => (rank.get(a) as number) - (rank.get(b) as number));
	let next = 0;
	return ids.map((id) => (rank.has(id) ? (known[next++] as string) : id));
}
