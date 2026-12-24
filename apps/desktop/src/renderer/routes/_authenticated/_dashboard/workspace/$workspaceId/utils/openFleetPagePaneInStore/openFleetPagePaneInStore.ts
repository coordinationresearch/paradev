import type { WorkspaceStore } from "@superset/panes";
import type { StoreApi } from "zustand/vanilla";
import {
	FLEET_PAGE_PANE_KIND,
	type FleetPagePaneData,
	type PaneViewerData,
} from "../../types";

/**
 * A page already open comes forward at the version its pane was left on, or at
 * `revision` when one is named.
 */
export function openFleetPagePaneInStore(
	store: StoreApi<WorkspaceStore<PaneViewerData>>,
	page: string,
	revision?: number,
): void {
	const isNamed = revision !== undefined;
	const data: FleetPagePaneData = isNamed
		? { page, revision, follows: true }
		: { page };
	store.getState().addTab({
		panes: [{ kind: FLEET_PAGE_PANE_KIND, data }],
		replaceData: isNamed,
	});
}
