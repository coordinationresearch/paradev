import type { FolderStage } from "../orderSidebar";
import { splitTag } from "../rowName";

/**
 * The order the user's sessions need them in. A port of the launcher's
 * `Queue.swift` (Fleet repo), reading the stage and tag that the stage hook
 * writes into each workspace's sidebar folder and name.
 */
export type Stage =
	| "grill"
	| "quick"
	| "review"
	| "peek"
	| "running"
	| "scheduled"
	| "done"
	| "later";
/** The stage hook stores Important as `high`. */
export type Priority = "urgent" | "high";

export interface QueueWorkspace {
	id: string;
	hostId: string;
	name: string;
	tags?: string[];
	updatedAt: Date | string | number | null;
	lastActivityAt: number | null;
	hostReachable: boolean;
	archivedAt?: number | null;
}

export interface QueueItem {
	id: string;
	hostId: string;
	reachable: boolean;
	stage: Stage;
	priority: Priority | null;
	/** The name without its mark, stage icon and tag. */
	title: string;
	/** The hook's tag as the name carries it: "⏳ 40m", "🔴 8m late". */
	tag: string;
	/** Lower goes first; a tile gives way only to a lower level. */
	level: number;
	/** The sorter is sure the user'd take the recommendation. */
	green?: boolean;
	score: number;
	/** Epoch ms when the wait began. */
	since: number | null;
}

const STAGE_ICONS: ReadonlyArray<readonly [string, Stage]> = [
	["🔥", "grill"],
	["✋", "quick"],
	["👀", "review"],
	["🔍", "peek"],
	["🏃", "running"],
	["⚙️", "running"],
	["✅", "done"],
	["💤", "later"],
	["🕒", "scheduled"],
	// Standby, until Scheduled took it in on 2026-12-30.
	["⏸️", "scheduled"],
	["⏸", "scheduled"],
];
export const STAGE_ICON: Record<Stage, string> = {
	grill: "🔥",
	quick: "✋",
	review: "👀",
	peek: "🔍",
	running: "🏃",
	scheduled: "🕒",
	done: "✅",
	later: "💤",
};
/** The stage folders that count only by their whole name, so "🕒 Ideas" stays the user's. */
const EXACT_FOLDERS: ReadonlyMap<string, string> = new Map([
	["🕒", "🕒 scheduled"],
	["⏸", "⏸ standby"],
]);

/** The stage a folder's name or tag stands for: its first word is a stage icon. */
export function folderNameStage(name: string): Stage | null {
	const text = name.replace(/️/gu, "").trim().toLowerCase();
	const icon = text.split(/\s+/u)[0] ?? "";
	const exact = EXACT_FOLDERS.get(icon);
	if (exact !== undefined && exact !== text) return null;
	const match = STAGE_ICONS.find(
		([stageIcon]) => stageIcon.replace(/️/gu, "") === icon,
	);
	return match?.[1] ?? null;
}

/** The stage hook's folder for a stage, as the tag ParaDev stores. Parked was Later until 2026-12-30. */
export function stageFolderName(stage: Stage): string {
	return `${STAGE_ICON[stage]} ${stage === "later" ? "parked" : stage}`;
}
const MARKS: ReadonlyArray<readonly [string, Priority]> = [
	["🚨", "urgent"],
	["⭐", "high"],
];

/** How quickly the user can settle it: a Quick is one line, a Grill is a sitting. */
const EASE: Partial<Record<Stage, number>> = { quick: 3, review: 2, grill: 1 };

/** The hook's own test for what may follow a mark or a stage icon. */
function startsWithEmoji(text: string): boolean {
	const code = text.codePointAt(0) ?? 0;
	return (code >= 0x2190 && code <= 0x2bff) || code >= 0x1f000;
}

export function splitMark(name: string): {
	priority: Priority | null;
	rest: string;
} {
	for (const [mark, priority] of MARKS) {
		for (const head of [`${mark}️ `, `${mark} `]) {
			const rest = name.slice(head.length);
			if (name.startsWith(head) && startsWithEmoji(rest)) {
				return { priority, rest };
			}
		}
	}
	return { priority: null, rest: name };
}

export function readName(name: string) {
	const before = splitMark(name);
	let rest = before.rest;
	let stage: Stage | null = null;
	for (const [icon, iconStage] of STAGE_ICONS) {
		const after = rest.slice(icon.length + 1);
		// "✋ Status check ⏳ 6h": with no emoji of its own after the icon, the
		// hook's tag at the end says the icon is the hook's stage, not the user's.
		if (
			rest.startsWith(`${icon} `) &&
			(startsWithEmoji(after) || splitTag(after).tag !== "")
		) {
			stage = iconStage;
			rest = after;
			break;
		}
	}
	// "👀 🚨 📝 Draft": a mark typed after the stage icon counts too.
	const after = splitMark(rest);
	const { label, tag } = splitTag(after.rest);
	return {
		priority: before.priority ?? after.priority,
		stage,
		title: label,
		tag,
	};
}

/** The hook's mark and stage icon at the start of a name, and the rest from the session's own emoji on. */
export function splitIcons(name: string): {
	priority: Priority | null;
	stage: string | null;
	rest: string;
} {
	const { priority, stage, title, tag } = readName(name);
	if (!startsWithEmoji(title)) {
		return { ...splitMark(name), stage: null };
	}
	return {
		priority,
		stage: stage && STAGE_ICON[stage],
		rest: tag ? `${title} ${tag}` : title,
	};
}

function stageFromTags(tags: readonly string[] | undefined): Stage | null {
	for (const tag of tags ?? []) {
		const stage = folderNameStage(tag);
		if (stage) return stage;
	}
	return null;
}

/** A workspace's stage: its folder's tag, else the stage icon in its name. */
export function queueStage(
	workspace: Pick<QueueWorkspace, "name" | "tags">,
): Stage | null {
	return stageFromTags(workspace.tags) ?? readName(workspace.name).stage;
}

const UNIT_MS = { m: 60_000, h: 3_600_000, d: 86_400_000 } as const;

/** How long "⏳ 2h" says the user has been waited on, or null for any other tag. */
export function tagWaitMs(tag: string): number | null {
	const wait = /^⏳\s+(\d+(?:\.\d)?)([mhd])/u.exec(tag);
	if (!wait) return null;
	return Number(wait[1]) * UNIT_MS[wait[2] as keyof typeof UNIT_MS];
}

/** When "⏳ 2h" says the wait began. `updatedAt` moves each time the tag is redrawn. */
function waitStart(tag: string, now: number): number | null {
	const wait = tagWaitMs(tag);
	return wait === null ? null : now - wait;
}

/** When "🟢 18h" or "🟠 4m" says a Scheduled session wakes, or null with no time. */
function wakesAt(tag: string, now: number): number | null {
	const left = /^(?:🟢|🟠)\s+(\d+(?:\.\d)?)([mhd])/u.exec(tag);
	if (!left) return null;
	return now + Number(left[1]) * UNIT_MS[left[2] as keyof typeof UNIT_MS];
}

/** The trailing "2:10" of an older name, passed 10 or more minutes ago. */
function clockPassed(tag: string, now: number): boolean {
	const clock = /^(\d{1,2}):(\d{2})$/.exec(tag);
	if (!clock) return false;
	const date = new Date(now);
	const minutes = date.getHours() * 60 + date.getMinutes();
	const due = (Number(clock[1]) % 12) * 60 + Number(clock[2]);
	const late = (((minutes - due) % 720) + 720) % 720;
	return late >= 10 && late < 360;
}

function toMs(value: QueueWorkspace["updatedAt"]): number | null {
	if (value == null) return null;
	const ms = new Date(value).getTime();
	return Number.isNaN(ms) ? null : ms;
}

export function asksUser(stage: Stage | FolderStage): boolean {
	return stage === "quick" || stage === "review" || stage === "grill";
}

const SCHEDULED_LEVEL = 5;
const DONE_LEVEL = 6;

function levelOf(stage: Stage, marked: boolean, overdue: boolean): number {
	if (marked && (asksUser(stage) || stage === "done")) return 0;
	if (asksUser(stage)) return 1;
	if (stage === "peek") return 2;
	if (stage === "running") return overdue ? 3 : 4;
	if (stage === "scheduled") return overdue ? 3 : SCHEDULED_LEVEL;
	return DONE_LEVEL;
}

function compare(a: QueueItem, b: QueueItem): number {
	if (a.level !== b.level) return a.level - b.level;
	if (a.level === 0 && a.priority !== b.priority) {
		return a.priority === "urgent" ? -1 : 1;
	}
	if (a.level === 1 && !a.green !== !b.green) return a.green ? -1 : 1;
	if (a.level === 1 && a.score !== b.score) return b.score - a.score;
	if (a.since !== b.since) {
		if (a.since === null) return 1;
		if (b.since === null) return -1;
		// Done: the newest first. Scheduled: the soonest to wake. Everything else: the longest wait first.
		return a.level === DONE_LEVEL ? b.since - a.since : a.since - b.since;
	}
	return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** What the sorter says of a workspace's open question. */
export interface QueueRank {
	score: number;
	green: boolean;
	since: number | null;
}

/** Each open question's rank, by `rankKey`. */
export type QueueRanks = ReadonlyMap<string, QueueRank>;

/** A session's key in `QueueRanks`: the Mac it runs on and its ID. */
export function rankKey(session: { id: string; hostId: string }): string {
	return `${session.hostId}|${session.id}`;
}

function toItem(
	workspace: QueueWorkspace,
	stage: Stage,
	now: number,
	ranks?: QueueRanks,
): QueueItem {
	const name = readName(workspace.name);
	// A Scheduled name never had an older hook's clock: a time at its end is the user's own title's ("Meet at 2:10").
	const overdue =
		name.tag.startsWith("🔴") ||
		(stage !== "scheduled" && clockPassed(name.tag, now));
	const level = levelOf(stage, name.priority !== null, overdue);
	const waits = asksUser(stage) || level === 0;
	const rank = asksUser(stage) ? ranks?.get(rankKey(workspace)) : undefined;
	const since = waits
		? (waitStart(name.tag, now) ??
			toMs(workspace.updatedAt) ??
			workspace.lastActivityAt)
		: level === SCHEDULED_LEVEL
			? wakesAt(name.tag, now)
			: (workspace.lastActivityAt ?? toMs(workspace.updatedAt));
	return {
		id: workspace.id,
		hostId: workspace.hostId,
		reachable: workspace.hostReachable,
		stage,
		priority: name.priority,
		title: name.title,
		tag: name.tag,
		level,
		green: rank?.green,
		score: rank?.score ?? EASE[stage] ?? 0,
		since:
			rank?.since != null && (since === null || rank.since < since)
				? rank.since
				: since,
	};
}

/**
 * Every staged workspace but Parked, first to last in the order they need the user:
 * the launcher's own order. `ranks` is required so that no list can leave the
 * score out by mistake. A question it doesn't hold goes by its stage.
 */
export function rankWorkspaces(
	workspaces: readonly QueueWorkspace[],
	now: number,
	ranks: QueueRanks,
): QueueItem[] {
	const items: QueueItem[] = [];
	for (const workspace of workspaces) {
		if (workspace.archivedAt != null) continue;
		const stage = queueStage(workspace);
		if (!stage || stage === "later") continue;
		items.push(toItem(workspace, stage, now, ranks));
	}
	return items.sort(compare);
}

/** A pinned session's item, for one that left the queue: parked, or with no stage. */
export function parkedItem(workspace: QueueWorkspace, now: number): QueueItem {
	return toItem(workspace, queueStage(workspace) ?? "running", now);
}

/** How many sessions wait on the user, on the Macs that answer. */
export function waitingCount(workspaces: readonly QueueWorkspace[]): number {
	return workspaces.filter((workspace) => {
		if (workspace.archivedAt != null || !workspace.hostReachable) return false;
		const stage = queueStage(workspace);
		return stage !== null && asksUser(stage);
	}).length;
}
