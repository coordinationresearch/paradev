import type { WorkspaceState } from "@superset/panes";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import { useCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider";
import { runPaneLayoutOp } from "renderer/routes/_authenticated/utils/runPaneLayoutOp";
import { sourceOfKey, viewPane } from "../../utils/tileViews";
import { openPrivatePage } from "../../utils/upkeepOps";

type Layout = WorkspaceState<PaneViewerData> | undefined;

/**
 * Opens a tile's session full size, on its chat, with the tile's page or website
 * in front: beside the chat from the right sidebar, where a page without a tab
 * gets one, or in the chat's place from the main area.
 */
export function useOpenFromGrid() {
	const navigate = useNavigate();
	const collections = useCollections();

	return useCallback(
		(workspaceId: string, terminalId: string | null, viewKey: string) => {
			const paneIn = (slot: "rightPaneLayout" | "paneLayout") =>
				viewPane(
					collections.workspaceLocalState.get(workspaceId)?.[slot] as Layout,
					viewKey,
				);
			const inChatsPlace = paneIn("rightPaneLayout")
				? null
				: paneIn("paneLayout");
			const page = sourceOfKey(viewKey);
			if (
				page &&
				!inChatsPlace &&
				!paneIn("rightPaneLayout") &&
				collections.workspaceLocalState.get(workspaceId)
			) {
				if (page.kind === "private") {
					openPrivatePage(collections, { workspaceId, page: page.page });
				} else {
					runPaneLayoutOp(collections, workspaceId, {
						type: "open",
						tool: "pages",
						slug: page.slug,
					});
				}
			}
			const beside = inChatsPlace ? null : paneIn("rightPaneLayout");
			const paneId = beside ?? inChatsPlace;
			if (paneId) {
				runPaneLayoutOp(collections, workspaceId, { type: "focus", paneId });
			}
			// Asking for the terminal would bring its tab over the one in the main area.
			const search = terminalId && !inChatsPlace ? { terminalId } : undefined;
			void navigateToWorkspace(workspaceId, navigate, search && { search });
		},
		[navigate, collections],
	);
}
