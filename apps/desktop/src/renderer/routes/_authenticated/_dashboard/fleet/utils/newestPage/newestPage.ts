import type { Tab } from "@superset/panes";
import {
	FLEET_PAGE_PANE_KIND,
	type FleetPagePaneData,
	type PaneViewerData,
} from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { FleetPageSummary } from "shared/types/fleet-pages";
import { followsNewest } from "../fleetPageSession";
import { seenRevision } from "../seenPages";

export interface PageTab {
	tabId: string;
	paneId: string;
	page: string;
	/** The version the tab was left on. */
	revision?: number;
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
		const { page, revision, follows } = pane.data as FleetPagePaneData;
		const isPinned = !followsNewest({ revision, follows });
		return [{ tabId: tab.id, paneId: pane.id, page, revision, isPinned }];
	});
}

/**
 * The page that belongs in front: the one updated last, while the user hasn't seen
 * that version. An older page the user left unread stays where it is, and so does one
 * the user keeps on an older version.
 */
export function newestPageTab(
	tabs: readonly PageTab[],
	pages: readonly FleetPageSummary[],
	seen: Record<string, number>,
): (PageTab & { latest: number }) | null {
	let newest: (PageTab & { latest: number; at: number }) | null = null;
	for (const tab of tabs) {
		const row = pages.find(({ page }) => page === tab.page);
		if (!row?.updatedAt || row.latest === null) continue;
		const at = Date.parse(row.updatedAt);
		if (Number.isNaN(at) || (newest && newest.at >= at)) continue;
		newest = { ...tab, latest: row.latest, at };
	}
	if (!newest) return null;
	const { at: _, ...tab } = newest;
	if (tab.isPinned && tab.revision !== tab.latest) return null;
	const isSeen = seenRevision(seen, tab.page, tab.revision) >= tab.latest;
	return isSeen ? null : tab;
}
