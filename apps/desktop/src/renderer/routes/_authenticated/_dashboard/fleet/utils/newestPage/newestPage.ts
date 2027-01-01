import type { Tab } from "@superset/panes";
import {
	FLEET_PAGE_PANE_KIND,
	type FleetPagePaneData,
	type PaneViewerData,
} from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { FleetPageSummary } from "shared/types/fleet-pages";
import { followsNewest } from "../fleetPageSession";
import { type SeenPublish, seenRevision } from "../seenPages";

export interface PageTab {
	tabId: string;
	paneId: string;
	page: string;
	/** The version the tab was left on. */
	revision?: number;
	/** In `revision`'s place while that version has no number. */
	publish?: string;
	/** The user chose an older version, and the tab stays on it. */
	isPinned?: boolean;
}

/** The tabs that show one private page and nothing else. */
export function pageTabsOf(tabs: readonly Tab<PaneViewerData>[]): PageTab[] {
	return tabs.flatMap((tab) => {
		const [pane, ...others] = Object.values(tab.panes);
		if (!pane || others.length > 0 || pane.kind !== FLEET_PAGE_PANE_KIND) {
			return [];
		}
		const { page, revision, publish, follows } = pane.data as FleetPagePaneData;
		const isPinned = !followsNewest({ revision, publish, follows });
		return [
			{ tabId: tab.id, paneId: pane.id, page, revision, publish, isPinned },
		];
	});
}

function listedVersion(tab: PageTab, pages: readonly FleetPageSummary[]) {
	const row = pages.find(({ page }) => page === tab.page);
	if (!row?.updatedAt || row.latest === null) return null;
	const at = Date.parse(row.updatedAt);
	return Number.isNaN(at) ? null : { version: row.latest, at };
}

function queuedVersion(
	publish: string,
	seen: SeenPublish | undefined,
	isPinned = false,
) {
	if (seen?.publish === publish) return { version: publish, at: seen.at };
	return isPinned ? null : { version: publish, at: Number.POSITIVE_INFINITY };
}

/**
 * `queued` with each publish whose tab was in front, from when it was, by
 * `page:publish`. One that never loads then holds no later page back.
 */
export function withShown(
	queued: Record<string, SeenPublish>,
	tabs: readonly PageTab[],
	shownAt: ReadonlyMap<string, number>,
): Record<string, SeenPublish> {
	const all = { ...queued };
	for (const { page, publish } of tabs) {
		if (publish === undefined || queued[page]?.publish === publish) continue;
		const at = shownAt.get(`${page}:${publish}`);
		if (at !== undefined) all[page] = { publish, at };
	}
	return all;
}

/** By tab, when each publish with no number yet was made: later than every page until the user sees it. */
export function onTheWayAt(
	tabs: readonly PageTab[],
	queued: Record<string, SeenPublish>,
): Map<string, number> {
	return new Map(
		tabs.flatMap(({ tabId, page, publish, isPinned }) => {
			if (publish === undefined) return [];
			const found = queuedVersion(publish, queued[page], isPinned);
			return found ? [[tabId, found.at] as const] : [];
		}),
	);
}

/**
 * The page that belongs in front: the one updated last, while the user hasn't seen
 * that version. An older page the user left unread stays where it is, and so does one
 * the user keeps on an older version. A publish with no number yet is newer than any
 * version in the list until the user has seen it, unless the user picked it himself.
 */
export function newestPageTab(
	tabs: readonly PageTab[],
	pages: readonly FleetPageSummary[],
	seen: Record<string, number>,
	queued: Record<string, SeenPublish>,
): (PageTab & { version: number | string }) | null {
	let newest: { tab: PageTab; version: number | string; at: number } | null =
		null;
	for (const tab of tabs) {
		const found =
			tab.publish === undefined
				? listedVersion(tab, pages)
				: queuedVersion(tab.publish, queued[tab.page], tab.isPinned);
		if (!found || (newest && newest.at >= found.at)) continue;
		newest = { tab, ...found };
	}
	if (!newest) return null;
	const { tab, version } = newest;
	if (tab.isPinned && tab.revision !== version) return null;
	const isSeen =
		typeof version === "number"
			? seenRevision(seen, tab.page, tab.revision) >= version
			: queued[tab.page]?.publish === version;
	return isSeen ? null : { ...tab, version };
}
