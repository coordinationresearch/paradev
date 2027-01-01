import type { WorkspaceState } from "@superset/panes";
import { useEffect, useRef } from "react";
import type { StoreApi } from "zustand/vanilla";

/** Fleet: a ref that turns true once this visit to the workspace had a tab. */
export function useHadTab<TData>(
	store: Pick<StoreApi<WorkspaceState<TData>>, "getState" | "subscribe">,
) {
	const hadTab = useRef(false);
	useEffect(() => {
		const look = () => {
			if (store.getState().tabs.length > 0) hadTab.current = true;
		};
		look();
		return store.subscribe(look);
	}, [store]);
	return hadTab;
}
