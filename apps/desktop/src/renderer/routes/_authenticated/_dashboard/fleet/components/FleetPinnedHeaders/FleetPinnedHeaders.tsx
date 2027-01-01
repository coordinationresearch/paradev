import { useLingui } from "@lingui/react/macro";
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	type WheelEvent,
} from "react";
import { createPortal } from "react-dom";
import { useDashboardSidebarDnd } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/hooks/useSidebarDnd";
import { useDashboardSidebarSelection } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/providers/DashboardSidebarSelectionProvider";
import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import { useSidebarLaneOrderStore } from "renderer/stores/sidebar-lane-order";
import { useSidebarSectionsCollapseStore } from "renderer/stores/sidebar-sections-collapse";
import type { CleanView, CleanViewProject } from "../../hooks/useCleanView";
import { useFleetPins } from "../../hooks/useFleetPins";
import { prioritySwitches } from "../../utils/cleanChoices";
import { dragFromPin } from "../../utils/dragFromPin";
import { useFleetSettings } from "../../utils/fleetSettings";
import { useFoldedCountsStore } from "../../utils/foldedCounts";
import { useKindHeadersStore } from "../../utils/kindHeaders";
import { type OpenMark, useHeaderOpenMark } from "../../utils/openMark";
import type { FolderStage } from "../../utils/orderSidebar";
import {
	type ListHeader,
	type PinnedSection,
	scrollUnderPins,
} from "../../utils/pinnedHeaders";
import { priorityRows } from "../../utils/priorityRows";
import {
	type ProjectStageCounts,
	rowStageCounts,
	stageCounts,
} from "../../utils/stageCounts";
import { FleetPinnedHeader } from "./components/FleetPinnedHeader";
import { FleetPinnedKind } from "./components/FleetPinnedKind";
import { FleetPinnedSection } from "./components/FleetPinnedSection";

/** A drop's rows can glide to their places for up to 250ms. */
const DROP_SETTLE_MS = 300;

/** Whether something is dragged, and a count that changes once a drop's rows are at rest. */
function useDragRest(): { isDragging: boolean; rests: number } {
	const isDragging = useDashboardSidebarDnd().activeId !== null;
	const [rests, setRests] = useState(0);
	useEffect(() => {
		if (!isDragging) return;
		return () => {
			setTimeout(() => setRests((count) => count + 1), DROP_SETTLE_MS);
		};
	}, [isDragging]);
	return { isDragging, rests };
}

interface FleetPinnedHeadersProps {
	projects: DashboardSidebarProject[];
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	sessionWorkspaces: DashboardSidebarWorkspace[];
	/** The rows and folders the Sessions lane lists. */
	sessionChildren: DashboardSidebarProjectChild[];
	/** Every project as it is now, for the Priority rows' stages. */
	folders: DashboardSidebarProject[];
	/** What the list shows in By project and One list, null in All. */
	cleanView: CleanView | null;
}

/**
 * The headers of the projects scrolled out of view, drawn over the list's top
 * and bottom edges.
 * project headers"), with the Priority, Recent, Queue and Sessions headers among
 * them. A quiet project's header stays in the
 * list: with 34 projects the quiet ones filled the limit and the busiest had no
 * room. A click scrolls to the project and opens nothing, and a drag moves the
 * project.
 *
 * Mount it in the sidebar's scroller, which `anchor` finds. The headers are
 * drawn beside the scroller, over it, and `useFleetPins` cuts the rows off under
 * them, so the sidebar's glass shows behind both. The wheel over a pinned header
 * still scrolls the list.
 *
 * It steps aside for a drag, whose drop targets it would cover, and for a
 * selection, whose toolbar sticks to the same top edge. Screen readers and Tab
 * skip it: the rows it copies are in the list.
 *
 * It works in every view: By project pins its sections and projects, and One
 * list its sections and headings. It draws nothing while Sticky headers is off in the View
 * popover, as it is unless the user turns it on.
 */
export function FleetPinnedHeaders(props: FleetPinnedHeadersProps) {
	const sticksHeaders = useFleetSettings((state) => state.sticksHeaders);
	return sticksHeaders ? <StuckHeaders {...props} /> : null;
}

function StuckHeaders({
	projects,
	pinnedWorkspaces,
	sessionWorkspaces,
	sessionChildren,
	folders,
	cleanView,
}: FleetPinnedHeadersProps) {
	const { t } = useLingui();
	const anchor = useRef<HTMLDivElement>(null);
	const { isDragging, rests } = useDragRest();
	const { selectedWorkspaceIds } = useDashboardSidebarSelection();
	const layout = useMemo(
		() => ({ projects, cleanView, rests }),
		[projects, cleanView, rests],
	);
	const pins = useFleetPins(
		anchor,
		!isDragging && selectedWorkspaceIds.length === 0,
		layout,
	);
	const byId = useMemo(
		() =>
			new Map<
				string,
				{ project: DashboardSidebarProject; clean?: CleanViewProject }
			>(
				cleanView
					? cleanView.listed.map((clean) => [
							clean.project.id,
							{ project: clean.project, clean },
						])
					: projects.map((project) => [project.id, { project }]),
			),
		[projects, cleanView],
	);
	const laneOrder = useSidebarLaneOrderStore((state) => state.order);
	const marked = useMemo(
		() =>
			priorityRows(
				pinnedWorkspaces,
				projects,
				sessionWorkspaces,
				laneOrder,
				folders,
			),
		[pinnedWorkspaces, projects, sessionWorkspaces, laneOrder, folders],
	);
	const priorityCounts = useMemo(() => rowStageCounts(marked), [marked]);
	const choices = useFleetSettings((state) => state.cleanChoices);
	const switches = useMemo(
		() =>
			cleanView
				? prioritySwitches(
						choices,
						cleanView.layout === "list",
						priorityCounts.stages,
					)
				: undefined,
		[cleanView, choices, priorityCounts],
	);
	const priorityMark = useHeaderOpenMark(false, marked, "priority");
	const sessionCounts = useMemo(
		() => stageCounts(sessionChildren),
		[sessionChildren],
	);
	const sessionsMark = useHeaderOpenMark(
		useSidebarSectionsCollapseStore((state) => state.collapsed.sessions),
		getProjectChildrenWorkspaces(sessionChildren),
	);
	const folded = useFoldedCountsStore();
	const kindHeaders = useKindHeadersStore((state) => state.headers);
	const foldedCounts = (count: number | null) =>
		count === null ? undefined : { stages: [], total: count };
	const sections: Record<
		PinnedSection,
		{
			label: string;
			counts: ProjectStageCounts | undefined;
			switches?: ReadonlyMap<FolderStage, boolean>;
			openMark: OpenMark | undefined;
		}
	> = {
		priority: {
			label: "Priority",
			counts: priorityCounts,
			switches,
			openMark: priorityMark,
		},
		recent: {
			label: "Recent",
			counts: foldedCounts(folded.recent),
			openMark: undefined,
		},
		queue: {
			label: "Queue",
			counts: foldedCounts(folded.queue),
			openMark: undefined,
		},
		sessions: {
			label: t({ message: "Sessions" }),
			counts: sessionCounts,
			openMark: sessionsMark,
		},
	};
	const jumpTo = useCallback((selector: string) => {
		const target = anchor.current?.parentElement?.querySelector(selector);
		if (target) scrollUnderPins(target);
	}, []);
	const pressProject = useCallback(
		(projectId: string, press: MouseEvent, pin: HTMLElement) => {
			const row = anchor.current?.parentElement?.querySelector(
				`[data-fleet-project="${CSS.escape(projectId)}"]`,
			);
			if (row) dragFromPin(press, pin, row);
		},
		[],
	);
	const jumpToProject = useCallback(
		(projectId: string) =>
			jumpTo(`[data-fleet-project="${CSS.escape(projectId)}"]`),
		[jumpTo],
	);

	const renderHeader = ({ id, kind }: ListHeader) => {
		if (kind === "section")
			return (
				<FleetPinnedSection
					key={id}
					id={id}
					section={id as PinnedSection}
					{...sections[id as PinnedSection]}
					onJump={() => jumpTo(`[data-fleet-section="${id}"]`)}
				/>
			);
		if (kind === "stage") {
			const header = kindHeaders.get(id);
			return (
				header && (
					<FleetPinnedKind
						key={`stage-${id}`}
						{...header}
						onJump={() => jumpTo(`[data-fleet-kind="${id}"]`)}
					/>
				)
			);
		}
		const listed = byId.get(id);
		return (
			listed && (
				<FleetPinnedHeader
					key={id}
					{...listed}
					onJump={jumpToProject}
					onPress={pressProject}
				/>
			)
		);
	};

	const { scroller, box } = pins;
	const scrollList = (event: WheelEvent) =>
		scroller?.scrollBy({ top: event.deltaY });

	const renderGroup = (headers: ListHeader[], edge: string) =>
		headers.length > 0 && (
			<div
				className={`pointer-events-auto absolute inset-x-0 flex flex-col ${edge}`}
				onWheel={scrollList}
			>
				{headers.map(renderHeader)}
			</div>
		);

	return (
		<div ref={anchor} hidden>
			{scroller?.parentElement &&
				createPortal(
					<div
						aria-hidden
						className="pointer-events-none absolute z-10"
						style={box}
					>
						{renderGroup(pins.top, "top-0")}
						{renderGroup(pins.bottom, "bottom-0")}
					</div>,
					scroller.parentElement,
				)}
		</div>
	);
}
