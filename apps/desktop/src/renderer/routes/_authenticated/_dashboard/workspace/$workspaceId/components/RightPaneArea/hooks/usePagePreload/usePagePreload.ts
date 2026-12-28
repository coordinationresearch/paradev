import type { WorkspaceStore } from "@superset/panes";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import type { PaneViewerData } from "../../../../types";
import { pagesToPreload } from "../../utils/pagesToPreload";

/** Past the switch itself, so flicking through workspaces loads no pages. */
const SETTLE_MS = 700;
const NOTHING: readonly string[] = [];

/** Fleet: the page tabs of the workspace just opened, to load before a click. */
export function usePagePreload(
	store: StoreApi<WorkspaceStore<PaneViewerData>>,
): readonly string[] {
	const tabs = useStore(store, (state) => state.tabs);
	const activeTabId = useStore(store, (state) => state.activeTabId);
	const [settledStore, setSettledStore] = useState<typeof store | null>(null);

	useEffect(() => {
		const timer = setTimeout(() => setSettledStore(store), SETTLE_MS);
		return () => clearTimeout(timer);
	}, [store]);

	return useMemo(
		() =>
			settledStore === store ? pagesToPreload(tabs, activeTabId) : NOTHING,
		[settledStore, store, tabs, activeTabId],
	);
}
