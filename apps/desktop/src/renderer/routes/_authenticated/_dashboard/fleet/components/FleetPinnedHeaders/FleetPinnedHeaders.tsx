import { useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import {
	type CSSProperties,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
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
import { useFleetPins } from "../../hooks/useFleetPins";
import { FLEET_SIDEBAR_GROUND_CLASS } from "../../utils/flatShell";
import { type OpenMark, useHeaderOpenMark } from "../../utils/openMark";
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
import { FleetPinnedSection } from "./components/FleetPinnedSection";

/** Until the rows a drop moved are back at rest: they unfold and glide for up to 250ms. */
const DROP_SETTLE_MS = 300;

/** True from a drag's start until the list is at rest after its drop. */
function useDragUnsettled(): boolean {
	const isDragging = useDashboardSidebarDnd().activeId !== null;
	const [isSettled, setIsSettled] = useState(true);
	useEffect(() => {
		if (isDragging) {
			setIsSettled(false);
			return;
		}
		const timer = setTimeout(() => setIsSettled(true), DROP_SETTLE_MS);
		return () => clearTimeout(timer);
	}, [isDragging]);
	return isDragging || !isSettled;
}

/**
 * The headers of the projects scrolled out of view, drawn over the list's top
 * and bottom edges.
 * Priority and Sessions have a header there too.
 * A quiet project's header stays in the list: with 34
 * projects the quiet ones filled the limit and the busiest had no room. A click
 * scrolls to the project and opens nothing.
 *
 * Mount it last in the sidebar's scroller. It is stuck to the scroller's
 * bottom edge with no height, so no row moves, and the wheel over a pinned
 * header still scrolls the list.
 *
 * It steps aside for a drag, whose drop targets it would cover, and for a
 * selection, whose toolbar sticks to the same top edge. Screen readers and Tab
 * skip it: the rows it copies are in the list.
 */
export function FleetPinnedHeaders({
	projects,
	pinnedWorkspaces,
	sessionWorkspaces,
	sessionChildren,
	folders,
}: {
	projects: DashboardSidebarProject[];
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	sessionWorkspaces: DashboardSidebarWorkspace[];
	/** The rows and folders the Sessions lane lists. */
	sessionChildren: DashboardSidebarProjectChild[];
	/** Every project as it is now, for the Priority rows' stages. */
	folders: DashboardSidebarProject[];
}) {
	const { t } = useLingui();
	const anchor = useRef<HTMLDivElement>(null);
	const isDragUnsettled = useDragUnsettled();
	const { selectedWorkspaceIds } = useDashboardSidebarSelection();
	const pins = useFleetPins(
		anchor,
		!isDragUnsettled && selectedWorkspaceIds.length === 0,
		projects,
	);
	const byId = useMemo(
		() => new Map(projects.map((project) => [project.id, project])),
		[projects],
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
	const priorityMark = useHeaderOpenMark(false, marked, "priority");
	const sessionCounts = useMemo(
		() => stageCounts(sessionChildren),
		[sessionChildren],
	);
	const sessionsMark = useHeaderOpenMark(
		useSidebarSectionsCollapseStore((state) => state.collapsed.sessions),
		getProjectChildrenWorkspaces(sessionChildren),
	);
	const sections: Record<
		PinnedSection,
		{
			label: string;
			counts: ProjectStageCounts;
			openMark: OpenMark | undefined;
		}
	> = {
		priority: {
			label: "Priority",
			counts: priorityCounts,
			openMark: priorityMark,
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
					section={id as PinnedSection}
					{...sections[id as PinnedSection]}
					onJump={() => jumpTo(`[data-fleet-section="${id}"]`)}
				/>
			);
		const project = byId.get(id);
		return (
			project && (
				<FleetPinnedHeader key={id} project={project} onJump={jumpToProject} />
			)
		);
	};

	const renderGroup = (headers: ListHeader[], edge: CSSProperties) =>
		headers.length > 0 && (
			<div
				className={cn(
					"absolute inset-x-0 flex flex-col",
					FLEET_SIDEBAR_GROUND_CLASS,
				)}
				style={edge}
			>
				{headers.map(renderHeader)}
			</div>
		);

	return (
		<div ref={anchor} aria-hidden className="sticky bottom-0 z-10 h-0">
			{renderGroup(pins.top, { top: -pins.height })}
			{renderGroup(pins.bottom, { bottom: 0 })}
		</div>
	);
}
