import type { Tab } from "@superset/panes";
import {
	type BrowserPaneData,
	FLEET_PAGE_PANE_KIND,
	type FleetPagePaneData,
	type PaneViewerData,
} from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { FleetPageSummary } from "shared/types/fleet-pages";
import type { FleetSaid, FleetSaidLink } from "shared/types/fleet-said";
import { pageName } from "../pageIcon";
import { saidLine } from "../saidLine";

/** A shorter title is in too many sentences to mean the page. */
const MIN_TITLE = 4;

export interface LastReply {
	at: number;
	/** When the user asked for it; null when that isn't known. */
	askedAt: number | null;
	words: string;
	links: readonly FleetSaidLink[];
	/** It ended on a question or on something for the user to look at. */
	waits: boolean;
}

/** The finished reply in what an agent said; null while its turn runs. */
export function lastReply(said: FleetSaid | null): LastReply | null {
	if (said?.kind !== "stop") return null;
	const { stage } = saidLine(said.line);
	return {
		at: said.at,
		askedAt: said.askedAt ?? null,
		words: `${said.above ?? ""}\n${said.line}`.toLowerCase(),
		links: said.links ?? [],
		waits: stage === "grill" || stage === "quick" || stage === "review",
	};
}

const madeAt = (page: FleetPageSummary) =>
	Date.parse(page.updatedAt ?? "") || 0;

/** The private pages a reply is about, the one it names first and then the newest. */
function pagesOf(
	reply: LastReply,
	pages: readonly FleetPageSummary[],
): FleetPageSummary[] {
	const isNamed = ({ title }: FleetPageSummary) => {
		const name = pageName(title).toLowerCase();
		return name.length >= MIN_TITLE && reply.words.includes(name);
	};
	const isFromIts = (page: FleetPageSummary) =>
		reply.askedAt !== null &&
		madeAt(page) >= reply.askedAt &&
		madeAt(page) <= reply.at;
	return pages
		.filter((page) => isNamed(page) || isFromIts(page))
		.sort(
			(a, b) =>
				Number(isNamed(b)) - Number(isNamed(a)) || madeAt(b) - madeAt(a),
		);
}

/** The page a reply waits on the user to look at. */
export function waitingPage(
	reply: LastReply | null,
	pages: readonly FleetPageSummary[],
): string | null {
	return (reply?.waits && pagesOf(reply, pages)[0]?.page) || null;
}

const site = (url: string) =>
	/[?#]/.test(url) ? url : url.replace(/\/+$/, "");

function sitesIn(tab: Tab<PaneViewerData>): string[] {
	return Object.values(tab.panes).flatMap(({ kind, data }) => {
		if (kind !== "browser") return [];
		const { url, linkedAs } = data as BrowserPaneData;
		return linkedAs ? [site(url), site(linkedAs)] : [site(url)];
	});
}

function pagesIn(tab: Tab<PaneViewerData>): string[] {
	return Object.values(tab.panes).flatMap(({ kind, data }) =>
		kind === FLEET_PAGE_PANE_KIND ? [(data as FleetPagePaneData).page] : [],
	);
}

/** The sites a reply links that have no tab yet. */
export function missingSites(
	tabs: readonly Tab<PaneViewerData>[],
	reply: LastReply,
): FleetSaidLink[] {
	const open = new Set(tabs.flatMap(sitesIn));
	return reply.links.filter(({ url }) => !open.has(site(url)));
}

/**
 * The tabs from left to right, the one the user needs most at the right end:
 * the oldest first up to the newest, then what the last reply names
 * (its pages, then its sites), then the page that waits on the user. `onTheWay` has the
 * time of each tab whose page isn't in the list yet.
 */
export function tabsByReply(
	tabs: readonly Tab<PaneViewerData>[],
	pages: readonly FleetPageSummary[],
	reply: LastReply | null,
	onTheWay: ReadonlyMap<string, number> = new Map(),
): Tab<PaneViewerData>[] {
	const waiting = waitingPage(reply, pages);
	const named = [
		...(waiting ? [`page:${waiting}`] : []),
		...(reply?.links.map(({ url }) => `site:${site(url)}`) ?? []),
		...(reply ? pagesOf(reply, pages).map(({ page }) => `page:${page}`) : []),
	];
	const updated = new Map(pages.map((page) => [page.page, madeAt(page)]));
	const placed = tabs.map((tab) => {
		const inTab = pagesIn(tab);
		const names = new Set([
			...inTab.map((page) => `page:${page}`),
			...sitesIn(tab).map((url) => `site:${url}`),
		]);
		const place = named.findIndex((name) => names.has(name));
		const isOnlyPages = inTab.length === Object.keys(tab.panes).length;
		const at = Math.max(
			onTheWay.get(tab.id) ?? 0,
			...inTab.map((page) => updated.get(page) ?? 0),
		);
		return {
			tab,
			place: place === -1 ? named.length : place,
			at: isOnlyPages && at > 0 ? at : Math.max(at, tab.createdAt),
		};
	});
	return placed
		.sort((a, b) => b.place - a.place || a.at - b.at)
		.map(({ tab }) => tab);
}
