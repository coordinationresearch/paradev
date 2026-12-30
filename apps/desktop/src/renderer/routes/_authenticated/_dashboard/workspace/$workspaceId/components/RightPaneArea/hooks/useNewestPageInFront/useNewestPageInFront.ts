import type { WorkspaceStore } from "@superset/panes";
import { useEffect } from "react";
import {
	newestPageTab,
	pageTabsOf,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/newestPage";
import {
	forgetTouches,
	msUntilIdle,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageTouches";
import { privatePageTitles } from "renderer/routes/_authenticated/_dashboard/fleet/utils/privatePageTitles";
import { seenPages } from "renderer/routes/_authenticated/_dashboard/fleet/utils/seenPages";
import type { StoreApi } from "zustand/vanilla";
import type { PaneViewerData } from "../../../../types";

/**
 * Brings the page updated last to the front when the user hasn't seen that version:
 * at once when the user opens the session, and later once the user has left the open page
 * alone for 30 seconds.
 */
export function useNewestPageInFront(
	workspaceId: string,
	store: StoreApi<WorkspaceStore<PaneViewerData>>,
): void {
	useEffect(() => {
		const list = privatePageTitles.all(workspaceId);
		let timer: ReturnType<typeof setTimeout> | undefined;
		// Once for each version, so a page that can't load never pulls the user back.
		let broughtForward = "";
		const look = () => {
			clearTimeout(timer);
			const { tabs, activeTabId, setActiveTab } = store.getState();
			const newest = newestPageTab(
				pageTabsOf(tabs),
				list.getSnapshot() ?? [],
				seenPages.getState().seen,
			);
			if (!newest) return;
			const version = `${newest.page}:${newest.latest}`;
			if (newest.tabId === activeTabId) broughtForward = version;
			if (version === broughtForward) return;
			const wait = msUntilIdle(workspaceId);
			if (wait > 0) {
				timer = setTimeout(look, wait);
				return;
			}
			broughtForward = version;
			setActiveTab(newest.tabId);
		};
		const leave = [
			list.subscribe(look),
			store.subscribe(look),
			seenPages.subscribe(look),
		];
		look();
		return () => {
			clearTimeout(timer);
			for (const stop of leave) stop();
			forgetTouches(workspaceId);
		};
	}, [workspaceId, store]);
}
