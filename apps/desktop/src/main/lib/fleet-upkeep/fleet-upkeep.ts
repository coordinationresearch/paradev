import {
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
	isPaneRequest,
	isPrivateRequest,
	type PageClaim,
	type PageRequest,
	type PageVersion,
	type SidebarPane,
	versionOf,
} from "shared/types/fleet-pages";

/** Fleet's folder for the fork: `rules.json`, `types.json` and `pages/` in, `shown.json` out. */
export const FLEET_PARADEV_DIR = join(homedir(), ".config/fleet/paradev");

/** A request older than this is ignored (`PENDING_FOR`). */
export const PENDING_FOR_S = 24 * 60 * 60;

/** The kinds of session Fleet sorts, in the order it writes them. */
const SESSION_TYPES = ["bug", "feature", "plan", "upkeep", "task"] as const;
export type SessionType = (typeof SESSION_TYPES)[number];

export interface WorkspaceType {
	id: string;
	/** Null when Fleet didn't say which Mac: the row is for every Mac. */
	hostId: string | null;
	type: SessionType;
}

/** How the launcher orders a workspace's open question (Fleet's `tick.ranks`). */
export interface WorkspaceRank {
	id: string;
	hostId: string;
	score: number;
	/** The sorter is sure the user'd take the recommendation as written. */
	green: boolean;
	/** Epoch ms when the sorter first saw it wait. */
	since: number | null;
}

/** When the user last wrote to a workspace, from any device (Fleet's `workspaces.wrote`). */
export interface WorkspaceWrote {
	id: string;
	/** Epoch ms. */
	at: number;
	/** `at` is when a session that moved between Macs began: the user never wrote to it. */
	began?: true;
}

export interface OpenedPage {
	/** Null for the Pages list, a private page, and a browser or file pane. */
	slug: string | null;
	/** The `at` of the last request applied. */
	opened: number;
	private?: OpenedPrivatePage;
}

/** `isLoading`: the pane is open and waits for the page's files. */
export type OpenedPrivatePage = {
	page: string;
	isLoading?: boolean;
} & PageVersion;

/** What became of a workspace's newest private request. */
export type PrivateShown = {
	page: string;
	at: number;
	state: "loading" | "opened" | "refused";
	/** Why it was refused: the page service's code. */
	code?: string;
} & PageVersion;

export interface ShownFile {
	upkeep?: 1;
	at: number;
	pid: number;
	started: string;
	version: string;
	/** The panes this build opens from a request. Fleet asks no build without it. */
	panes: readonly SidebarPane["tool"][];
	pages: Record<
		string,
		/** Null when no window reports the row: unknown, never "closed". */
		{ slug: string | null; opened: number | null; showing: boolean | null }
	>;
	/** There only while private pages are on: this build takes their requests. */
	private?: Record<string, PrivateShown>;
	/** Beside `private`: this build also takes a publish with no number yet. */
	privateQueued?: true;
	/** Beside it: this build opens a page before its files are here. */
	privateComing?: true;
}

function readJson(path: string): unknown {
	try {
		return JSON.parse(readFileSync(path, "utf8"));
	} catch {
		return null;
	}
}

/** `rules.json` as Fleet wrote it, or null when missing or unreadable. */
export function readRules(dir = FLEET_PARADEV_DIR): unknown {
	return readJson(join(dir, "rules.json"));
}

/** The rows of `types.json` with an id and a known type; none when missing or unreadable. */
export function readTypes(dir = FLEET_PARADEV_DIR): WorkspaceType[] {
	const file = readJson(join(dir, "types.json"));
	const rows = (file as { types?: unknown } | null)?.types;
	if (!Array.isArray(rows)) return [];
	const types: WorkspaceType[] = [];
	for (const row of rows) {
		if (typeof row !== "object" || row === null) continue;
		const { id, host_id: hostId, type } = row as Record<string, unknown>;
		if (typeof id !== "string" || id === "") continue;
		const known = SESSION_TYPES.find((word) => word === type);
		if (!known) continue;
		types.push({
			id,
			hostId: typeof hostId === "string" && hostId !== "" ? hostId : null,
			type: known,
		});
	}
	return types;
}

/** The ranks beside those types; none from a Fleet that doesn't send them. */
export function readRanks(dir = FLEET_PARADEV_DIR): WorkspaceRank[] {
	const file = readJson(join(dir, "types.json"));
	const rows = (file as { ranks?: unknown } | null)?.ranks;
	if (!Array.isArray(rows)) return [];
	const ranks: WorkspaceRank[] = [];
	for (const row of rows) {
		if (typeof row !== "object" || row === null) continue;
		const {
			id,
			host_id: hostId,
			score,
			green,
			since,
		} = row as Record<string, unknown>;
		if (typeof id !== "string" || typeof hostId !== "string") continue;
		if (typeof score !== "number") continue;
		ranks.push({
			id,
			hostId,
			score,
			green: green === true,
			since: typeof since === "number" ? since * 1000 : null,
		});
	}
	return ranks;
}

/** The user's last message to each session, beside those types; none from a Fleet that doesn't send them. */
export function readWrote(dir = FLEET_PARADEV_DIR): WorkspaceWrote[] {
	const file = readJson(join(dir, "types.json"));
	const rows = (file as { wrote?: unknown } | null)?.wrote;
	if (!Array.isArray(rows)) return [];
	return rows.flatMap((row) => {
		if (typeof row !== "object" || row === null) return [];
		const { id, at, began } = row as Record<string, unknown>;
		return typeof id === "string" && typeof at === "number"
			? [{ id, at: at * 1000, ...(began === true && { began }) }]
			: [];
	});
}

/** Fleet: the tools a request file may name, as `shown.json` lists them. */
const PANE_TOOLS = ["browser", "file"] as const;

/** A request's `pane`, or null when it isn't one this app opens: only web addresses and absolute paths. */
function readPane(value: unknown): SidebarPane | null {
	if (typeof value !== "object" || value === null) return null;
	const { tool, url, path, line } = value as Record<string, unknown>;
	if (tool === "browser" && typeof url === "string") {
		const protocol = URL.canParse(url) ? new URL(url).protocol : "";
		return protocol === "http:" || protocol === "https:" ? { tool, url } : null;
	}
	if (tool === "file" && typeof path === "string" && path.startsWith("/")) {
		return Number.isInteger(line) && (line as number) > 0
			? { tool, path, line: line as number }
			: { tool, path };
	}
	return null;
}

/** One request per `pages/<workspace id>.json`; a file that won't parse is skipped. */
export function readRequests(dir = FLEET_PARADEV_DIR): PageRequest[] {
	const pagesDir = join(dir, "pages");
	let names: string[];
	try {
		names = readdirSync(pagesDir);
	} catch {
		return [];
	}
	const requests: PageRequest[] = [];
	for (const name of names) {
		if (!name.endsWith(".json") || name.startsWith(".")) continue;
		const value = readJson(join(pagesDir, name));
		if (typeof value !== "object" || value === null) continue;
		const { slug, at, pane, background } = value as Record<string, unknown>;
		if (typeof at !== "number" || !Number.isFinite(at)) continue;
		if (pane !== undefined) {
			const asked = readPane(pane);
			if (!asked) continue;
			requests.push({
				workspaceId: name.slice(0, -".json".length),
				at,
				pane: asked,
				...(background === true && { background }),
			});
			continue;
		}
		if (slug !== null && (typeof slug !== "string" || slug === "")) continue;
		requests.push({ workspaceId: name.slice(0, -".json".length), slug, at });
	}
	return requests;
}

/**
 * The requests to apply now: newer than the last one applied for that
 * workspace and no more than a day old.
 */
export function dueRequests(
	requests: readonly PageRequest[],
	opened: ReadonlyMap<string, OpenedPage>,
	nowS: number,
): PageRequest[] {
	return requests.filter((request) => {
		if (nowS - request.at > PENDING_FOR_S) return false;
		const last = opened.get(request.workspaceId);
		return !last || request.at > last.opened;
	});
}

/** A due request main offered to one window, held in memory only. */
export interface PageOffer {
	at: number;
	target: number;
}

/**
 * The due requests to offer now: those with no offer for the same `at` to a
 * window that is still subscribed. An offer to a window that went, or for an
 * older request, is made again.
 */
export function requestsToOffer(
	due: readonly PageRequest[],
	offers: ReadonlyMap<string, PageOffer>,
	subscribed: (target: number) => boolean,
): PageRequest[] {
	return due.filter((request) => {
		const offer = offers.get(request.workspaceId);
		return !offer || offer.at !== request.at || !subscribed(offer.target);
	});
}

/**
 * Forgets the offer for a request a window released or failed to claim, so
 * the next scan offers it again while it is still due.
 */
export function dropOffer(
	offers: Map<string, PageOffer>,
	{ workspaceId, at }: { workspaceId: string; at: number },
): void {
	if (offers.get(workspaceId)?.at === at) offers.delete(workspaceId);
}

/** The page and version a request names, or null when it names no private page. */
export const targetOf = (
	request: PageRequest | Omit<PageClaim, "workspaceId" | "at">,
) =>
	"page" in request && request.page !== undefined
		? `${request.page}@${request.revision ?? request.publish}`
		: null;

/**
 * Whether a window may apply the request for `workspaceId` made at `at`:
 * it is still that workspace's request, newer than the last one applied,
 * and under a day old. A window told no drops the request it holds.
 */
export function mayClaim(
	requests: readonly PageRequest[],
	opened: ReadonlyMap<string, OpenedPage>,
	claim: PageClaim,
	nowS: number,
): boolean {
	return dueRequests(requests, opened, nowS).some(
		(request) =>
			request.workspaceId === claim.workspaceId &&
			request.at === claim.at &&
			targetOf(request) === targetOf(claim),
	);
}

/** What the last `shown.json` says was opened, so a restart reopens nothing. */
export function readOpened(dir = FLEET_PARADEV_DIR): Map<string, OpenedPage> {
	const opened = new Map<string, OpenedPage>();
	const file = readJson(join(dir, "shown.json"));
	if (typeof file !== "object" || file === null) return opened;
	const pages = (file as { pages?: unknown }).pages;
	if (typeof pages !== "object" || pages === null) return opened;
	for (const [workspaceId, entry] of Object.entries(pages)) {
		if (typeof entry !== "object" || entry === null) continue;
		const { slug, opened: at } = entry as Record<string, unknown>;
		if (typeof at !== "number") continue;
		opened.set(workspaceId, {
			slug: typeof slug === "string" ? slug : null,
			opened: at,
		});
	}
	const shown = (file as { private?: unknown }).private;
	if (typeof shown !== "object" || shown === null) return opened;
	for (const [workspaceId, entry] of Object.entries(shown)) {
		const last = opened.get(workspaceId);
		const { page, revision, publish, at, state } = (entry ??
			{}) as Partial<PrivateShown>;
		const isLoading = state === "loading";
		if (!last || at !== last.opened) continue;
		if (state !== "opened" && !isLoading) continue;
		if (typeof page !== "string") continue;
		const named = { page, ...(isLoading && { isLoading }) };
		if (typeof revision === "number") last.private = { ...named, revision };
		else if (typeof publish === "string") last.private = { ...named, publish };
	}
	return opened;
}

/** The record of a request that was just applied. */
export const openedBy = (request: PageRequest): OpenedPage =>
	isPrivateRequest(request)
		? {
				slug: null,
				opened: request.at,
				private: {
					page: request.page,
					...versionOf(request),
					...(request.title !== undefined && { isLoading: true }),
				},
			}
		: {
				slug: isPaneRequest(request) ? null : request.slug,
				opened: request.at,
			};

/** What was opened by its publish, once Fleet's request names its number. */
export function numberedSince(
	request: PageRequest,
	last: OpenedPage | undefined,
): OpenedPage | null {
	if (!isPrivateRequest(request) || request.revision === undefined) return null;
	if (last?.private?.publish === undefined) return null;
	const { page, isLoading } = last.private;
	if (page !== request.page || last.opened !== request.at) return null;
	const { revision } = request;
	return {
		...last,
		private: { page, revision, ...(isLoading && { isLoading }) },
	};
}

export function buildShown({
	running,
	nowS,
	pid,
	started,
	version,
	opened,
	showing,
	refused,
}: {
	/** False on a clean quit: `upkeep` goes, the pages stay. */
	running: boolean;
	nowS: number;
	pid: number;
	started: string;
	version: string;
	opened: ReadonlyMap<string, OpenedPage>;
	showing: ReadonlyMap<string, boolean>;
	/** Private requests turned away; undefined while private pages are off. */
	refused?: ReadonlyMap<string, PrivateShown>;
}): ShownFile {
	const pages: ShownFile["pages"] = {};
	for (const id of new Set([...opened.keys(), ...showing.keys()])) {
		const last = opened.get(id);
		pages[id] = {
			slug: last?.slug ?? null,
			opened: last?.opened ?? null,
			// Fleet: a window that went (or is reloading) reports nothing, and the stage hook reads false as
			// the user closing the page, so no report is null.
			showing: showing.get(id) ?? null,
		};
	}
	const shownPrivate: Record<string, PrivateShown> = {};
	for (const [id, { opened: at, private: page }] of opened) {
		if (!page) continue;
		const { isLoading, ...named } = page;
		shownPrivate[id] = {
			...named,
			at,
			state: isLoading ? "loading" : "opened",
		};
	}
	for (const [id, entry] of refused ?? []) shownPrivate[id] = entry;
	return {
		...(running ? { upkeep: 1 as const } : {}),
		at: nowS,
		pid,
		started,
		version,
		panes: PANE_TOOLS,
		pages,
		...(refused && {
			private: shownPrivate,
			privateQueued: true,
			privateComing: true,
		}),
	};
}

/** Writes `shown.json` through a temp file and a rename. */
export function writeShown(shown: ShownFile, dir = FLEET_PARADEV_DIR): void {
	mkdirSync(dir, { recursive: true });
	const path = join(dir, "shown.json");
	const temp = `${path}.${process.pid}.tmp`;
	writeFileSync(temp, `${JSON.stringify(shown)}\n`);
	renameSync(temp, path);
}
