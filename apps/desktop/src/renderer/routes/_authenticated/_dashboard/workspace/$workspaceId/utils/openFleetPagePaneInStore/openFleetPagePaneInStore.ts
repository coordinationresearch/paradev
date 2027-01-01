import type { WorkspaceStore } from "@superset/panes";
import { type PageVersion, versionOf } from "shared/types/fleet-pages";
import type { StoreApi } from "zustand/vanilla";
import {
	FLEET_PAGE_PANE_KIND,
	type FleetPagePaneData,
	type PaneViewerData,
} from "../../types";

/**
 * A page already open comes forward at the version its pane was left on, or at
 * `version` when one is named.
 */
export function openFleetPagePaneInStore(
	store: StoreApi<WorkspaceStore<PaneViewerData>>,
	page: string,
	version?: PageVersion,
): void {
	const data: FleetPagePaneData = version
		? { page, ...versionOf(version), follows: true }
		: { page };
	store.getState().addTab({
		panes: [{ kind: FLEET_PAGE_PANE_KIND, data }],
		replaceData: version !== undefined,
	});
}
