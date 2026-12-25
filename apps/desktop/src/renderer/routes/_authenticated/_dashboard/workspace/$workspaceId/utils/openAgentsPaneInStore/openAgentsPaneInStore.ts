import type { WorkspaceStore } from "@superset/panes";
import type { StoreApi } from "zustand/vanilla";
import { AGENTS_PANE_KIND, type PaneViewerData } from "../../types";

/** One Agents pane per area: opening it again shows the newly picked agent. */
export function openAgentsPaneInStore(
	store: StoreApi<WorkspaceStore<PaneViewerData>>,
	selected?: string,
): void {
	store.getState().openPane({
		pane: {
			kind: AGENTS_PANE_KIND,
			data: { kind: AGENTS_PANE_KIND, selected },
		},
	});
}
