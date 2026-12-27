import type { WorkspaceState } from "@superset/panes";
import { eq } from "@tanstack/db";
import { useLiveQuery } from "@tanstack/react-db";
import { useCallback, useEffect, useMemo } from "react";
import { usePagesList } from "renderer/routes/_authenticated/_dashboard/hooks/usePagesList";
import { usePrivatePageList } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/PagesListPane/hooks/usePrivatePageList";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import { useCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider";
import { fleetPageClient } from "../../utils/fleetPageClient";
import { useGridPinsStore } from "../../utils/gridPins";
import type { Stage } from "../../utils/queue";
import { useTileChoicesStore } from "../../utils/tileChoices";
import { focusedTileId } from "../../utils/tileFocus";
import {
	listTileViews,
	openingView,
	type TileView,
} from "../../utils/tileViews";

const CLOUD_PAGE_LIMIT = 20;

type Layout = WorkspaceState<PaneViewerData> | undefined;

/** What a session's tile can show and what it shows now. */
export function useTileViews(
	workspaceId: string,
	stage: Stage,
): {
	views: readonly TileView[];
	view: TileView;
	choose: (key: string) => void;
} {
	const collections = useCollections();
	const { data: rows = [] } = useLiveQuery(
		(query) =>
			query
				.from({ workspaceLocalState: collections.workspaceLocalState })
				.where(({ workspaceLocalState }) =>
					eq(workspaceLocalState.workspaceId, workspaceId),
				),
		[collections, workspaceId],
	);
	const right = rows[0]?.rightPaneLayout as Layout;
	const center = rows[0]?.paneLayout as Layout;
	const { pages: privatePages, failed } = usePrivatePageList(
		fleetPageClient,
		workspaceId,
	);
	const isPrivateWhole = privatePages !== null && !failed;
	const {
		items: cloudPages,
		isSuccess,
		hasNextPage,
	} = usePagesList(
		{ workspaceId, limit: CLOUD_PAGE_LIMIT },
		{ staleTime: 60_000 },
	);

	const isCloudWhole = isSuccess && !hasNextPage;

	const pinnedKey = useGridPinsStore(
		(state) =>
			state.pins.find((pin) => pin?.workspaceId === workspaceId)?.view ?? null,
	);
	const choice = useTileChoicesStore((state) => state.choices[workspaceId]);
	const lastBeside = useTileChoicesStore(
		(state) => state.lastBeside[workspaceId],
	);
	const chosenKey = pinnedKey ?? choice?.key ?? null;

	const views = useMemo(
		() =>
			listTileViews({
				layouts: [right, center],
				privatePages: privatePages ?? [],
				cloudPages,
				isWhole: { private: isPrivateWhole, cloud: isCloudWhole },
				keep: [chosenKey, lastBeside],
			}),
		[
			right,
			center,
			privatePages,
			cloudPages,
			isPrivateWhole,
			isCloudWhole,
			chosenKey,
			lastBeside,
		],
	);
	const view =
		views.find(({ key }) => key === chosenKey) ?? openingView(views, stage);

	const choose = useCallback(
		(key: string) => {
			useTileChoicesStore.getState().choose(workspaceId, key, stage);
			useGridPinsStore.getState().setView(workspaceId, key);
		},
		[workspaceId, stage],
	);

	// A new stage opens on its own view again, unless the user's in the tile.
	const chosenStage = choice?.stage;
	useEffect(() => {
		if (!chosenStage || chosenStage === stage) return;
		if (focusedTileId() === workspaceId) choose(view.key);
		else useTileChoicesStore.getState().forget(workspaceId);
	}, [chosenStage, stage, workspaceId, view.key, choose]);

	return { views, view, choose };
}
