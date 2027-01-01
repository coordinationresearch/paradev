import type { CreatePaneInput, Tab } from "@superset/panes";
import { NEW_TAB_PANE_KIND, type PaneViewerData } from "../../types";

export const NEW_TAB_PANE: CreatePaneInput<PaneViewerData> = {
	kind: NEW_TAB_PANE_KIND,
	data: { kind: NEW_TAB_PANE_KIND },
};

/** A tab with only the New Tab in it, and not one split off beside something. */
export function isNewTab(tab: Tab<PaneViewerData>): boolean {
	const panes = Object.values(tab.panes);
	return panes.length === 1 && panes[0]?.kind === NEW_TAB_PANE_KIND;
}
