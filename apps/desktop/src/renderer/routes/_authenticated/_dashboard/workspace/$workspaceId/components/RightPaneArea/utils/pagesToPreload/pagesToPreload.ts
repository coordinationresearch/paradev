import type { Tab } from "@superset/panes";
import {
	FLEET_PAGE_PANE_KIND,
	type PagesListPaneData,
	type PaneViewerData,
} from "../../../../types";

/** The tabs that hold one page and aren't on screen, the newest first: new tabs open at the end. */
export function pagesToPreload(
	tabs: readonly Tab<PaneViewerData>[],
	activeTabId: string | null,
): readonly string[] {
	return tabs
		.filter((tab) => {
			const [pane, ...others] = Object.values(tab.panes);
			if (tab.id === activeTabId || !pane || others.length > 0) return false;
			if (pane.kind === "pages-list")
				return (pane.data as PagesListPaneData).page !== undefined;
			return pane.kind === FLEET_PAGE_PANE_KIND || pane.kind === "page";
		})
		.map((tab) => tab.id)
		.reverse();
}
