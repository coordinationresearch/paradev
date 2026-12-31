import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useQueuePlaces } from "../../hooks/useQueuePlaces";
import { type CleanStage, listsStage } from "../../utils/cleanChoices";
import { limitRows } from "../../utils/cleanRows";
import { useFleetSettings } from "../../utils/fleetSettings";
import { useKindHeaders } from "../../utils/kindHeaders";
import { movedRows, showArrivals, withArrivals } from "../../utils/leavingRows";
import { LeavingIdsProvider } from "../../utils/leavingRowsContext";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { CopySectionProvider, useOpenIdIn } from "../../utils/openMark";
import { useNumberedRows } from "../../utils/projectNumbers";
import {
	byKind,
	holdKinds,
	type KindRow,
	kindIds,
	kindRows,
	limitKinds,
} from "../../utils/queueKinds";
import { useCopyRows } from "../../utils/rowPlaces";
import { FLEET_SECTION_GAP } from "../../utils/sidebarLayout";
import { useTierCollapseStore } from "../../utils/tierCollapse";
import { FleetQueueKind } from "./components/FleetQueueKind";

const NO_IDS: ReadonlySet<string> = new Set();
/** A kind's key among the lists opened with "Show N more". */
const folderOf = (kind: CleanStage) => `fleet-kind:${kind}`;

/**
 * One list: the queue's sessions with a heading for each kind, so the user can clear
 * every Quick in a run. The
 * launcher's order holds under each heading. It has what waits on the user, the
 * stages the user always shows, and the open session.
 */
export function FleetQueueKinds({
	pinnedWorkspaces,
	projects,
	folders,
	sessionWorkspaces,
	isHeld,
	onWorkspaceHover,
}: {
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	projects: DashboardSidebarProject[];
	folders: DashboardSidebarProject[];
	sessionWorkspaces: DashboardSidebarWorkspace[];
	isHeld: boolean;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const { placed, settled, leavingNow } = useQueuePlaces({
		pinnedWorkspaces,
		projects,
		folders,
		sessionWorkspaces,
	});
	const openId = useOpenIdIn(placed.all) ?? null;
	const choices = useFleetSettings((state) => state.cleanChoices);
	const opened = useOpenedFoldersStore((state) => state.ids);
	const toggleOpened = useOpenedFoldersStore((state) => state.toggle);
	const collapsed = useTierCollapseStore((state) => state.collapsed);
	const toggleTier = useTierCollapseStore((state) => state.toggle);

	const limited = useCallback(
		(rows: readonly KindRow[]) =>
			limitKinds(rows, (kind) => opened.includes(folderOf(kind)), openId),
		[opened, openId],
	);
	/** A row in a folded heading has no old place the user can see, so it goes to its new one at once. */
	const inView = useCallback(
		(rows: readonly KindRow[]) =>
			limited(rows).filter(({ kind }) => !collapsed[`kind-${kind}`]),
		[limited, collapsed],
	);
	const [placedRows, settledRows] = useMemo(() => {
		const isShown = (stage: Parameters<typeof listsStage>[1]) =>
			listsStage(choices, stage);
		return [
			kindRows(placed, isShown, openId),
			settled && kindRows(settled, isShown, openId),
		];
	}, [placed, settled, choices, openId]);
	const { rows: sorted, arrived } = useMemo(
		() =>
			leavingNow && settledRows
				? withArrivals(placedRows, settledRows, leavingNow.spots, inView)
				: { rows: placedRows, arrived: NO_IDS },
		[placedRows, settledRows, leavingNow, inView],
	);
	const last = useRef<KindRow[] | null>(null);
	const rows = useMemo(
		() => (isHeld ? holdKinds(last.current, sorted) : sorted),
		[isHeld, sorted],
	);
	useLayoutEffect(() => {
		last.current = rows;
	}, [rows]);

	const shown = useMemo(
		() => showArrivals(rows, arrived, limited),
		[rows, arrived, limited],
	);
	const leavingIds = useMemo(
		() =>
			leavingNow && settledRows
				? movedRows(
						leavingNow.spots.keys(),
						kindIds(shown),
						kindIds(limited(settledRows)),
					)
				: NO_IDS,
		[leavingNow, settledRows, shown, limited],
	);
	const onScreen = useMemo(
		() =>
			shown.flatMap(({ kind, workspace }) =>
				collapsed[`kind-${kind}`] ? [] : [workspace],
			),
		[shown, collapsed],
	);
	const { asking, stageOf } = settled ?? placed;
	useCopyRows("queue", onScreen.length > 0 ? onScreen : null, asking);
	useNumberedRows("queue", onScreen);

	const lists = useMemo(() => {
		const shownIds = new Set(shown.map(({ id }) => id));
		const kinds = byKind(rows);
		const isFolded = (kind: CleanStage) => collapsed[`kind-${kind}`] === true;
		const firstOpen = kinds.find(({ kind }) => !isFolded(kind))?.kind;
		return kinds.map(({ kind, rows }) => ({
			kind,
			isFolded: isFolded(kind),
			isFirstOpen: kind === firstOpen,
			shown: rows.filter(({ id }) => shownIds.has(id)),
			total: rows.length,
			least: limitRows(rows, false, openId).length,
			count: listsStage(choices, kind === "none" ? null : kind)
				? rows.length
				: null,
		}));
	}, [rows, shown, choices, collapsed, openId]);
	useKindHeaders(lists);
	if (lists.length === 0) return null;
	return (
		<div data-fleet-queue-section="" className={FLEET_SECTION_GAP}>
			<CopySectionProvider value="queue">
				<LeavingIdsProvider value={leavingIds}>
					{lists.map((list) => (
						<FleetQueueKind
							key={list.kind}
							{...list}
							stageOf={stageOf}
							onFold={() => toggleTier(`kind-${list.kind}`)}
							onShowMore={() => toggleOpened(folderOf(list.kind))}
							onWorkspaceHover={onWorkspaceHover}
						/>
					))}
				</LeavingIdsProvider>
			</CopySectionProvider>
		</div>
	);
}
