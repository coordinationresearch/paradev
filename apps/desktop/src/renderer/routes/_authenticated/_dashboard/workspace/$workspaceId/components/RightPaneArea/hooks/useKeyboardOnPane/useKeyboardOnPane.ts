import type { WorkspaceStore } from "@superset/panes";
import { type SyntheticEvent, useState } from "react";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";

/** Whether a key put the focus on a pane of the open tab itself, such as a page, where nothing in the pane shows it. */
export function useKeyboardOnPane(
	store: StoreApi<WorkspaceStore<PaneViewerData>>,
): {
	isKeyboardOnPane: boolean;
	onFocus: (event: SyntheticEvent) => void;
	/** A key after a click makes the focus visible with no new focus event. */
	onKeyUp: (event: SyntheticEvent) => void;
	onBlur: () => void;
} {
	const [paneId, setPaneId] = useState<string | null>(null);
	// React drops the blur of a pane that closes.
	const isKeyboardOnPane = useStore(
		store,
		(state) =>
			paneId !== null && state.getActiveTab()?.panes[paneId] !== undefined,
	);
	const update = ({ target }: SyntheticEvent) =>
		setPaneId(
			target instanceof HTMLElement &&
				target.matches("[data-pane-id]:focus-visible")
				? (target.dataset.paneId ?? null)
				: null,
		);
	return {
		isKeyboardOnPane,
		onFocus: update,
		onKeyUp: update,
		onBlur: () => setPaneId(null),
	};
}
