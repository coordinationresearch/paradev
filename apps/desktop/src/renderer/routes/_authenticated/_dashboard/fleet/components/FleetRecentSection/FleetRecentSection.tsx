import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DashboardSidebarCollapsible } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarCollapsible";
import { DashboardSidebarSectionHeader } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarSectionHeader";
import { DashboardSidebarWorkspaceItem } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspaceItem";
import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useSidebarLaneOrderStore } from "renderer/stores/sidebar-lane-order";
import { RECENT_ROW_ATTRIBUTE } from "../../utils/activeRowScroll";
import { sidebarRows } from "../../utils/priorityRows";
import { recentRows, useRecentSessionsStore } from "../../utils/recentSessions";
import { useCopyRows, useRowPlacesStore } from "../../utils/rowPlaces";
import { useTierCollapseStore } from "../../utils/tierCollapse";

/** How long a session stays open before it counts, so stepping past one with ⌘↓ doesn't. */
export const RECENT_AFTER_MS = 3000;

/**
 * The sessions the user was last in, under Priority.
 * Each is a second copy, as Priority's are, on one line with its project
 * as an icon. The order holds while the pointer is on it, since the session the user
 * just clicked moves to the top, and while the user steps through it with ⌘↑ and ⌘↓,
 * which would otherwise go back and forth between the first two. Gone with no rows.
 */
export function FleetRecentSection({
	activeWorkspaceId,
	pinnedWorkspaces,
	projects,
	sessionWorkspaces,
	onWorkspaceHover,
}: {
	activeWorkspaceId: string | null;
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	projects: DashboardSidebarProject[];
	sessionWorkspaces: DashboardSidebarWorkspace[];
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const ids = useRecentSessionsStore((state) => state.ids);
	const [held, setHeld] = useState<string[] | null>(null);
	useEffect(() => {
		if (!activeWorkspaceId) return;
		const { remember } = useRecentSessionsStore.getState();
		const timer = setTimeout(
			() => remember(activeWorkspaceId),
			RECENT_AFTER_MS,
		);
		return () => clearTimeout(timer);
	}, [activeWorkspaceId]);

	const isStepping = useRowPlacesStore(
		({ isStep, places }) => isStep && places[0]?.section === "recent",
	);
	const shownOrder = useRef(ids);
	const [stepHeld, setStepHeld] = useState<string[] | null>(null);
	useLayoutEffect(() => {
		setStepHeld(isStepping ? shownOrder.current : null);
	}, [isStepping]);
	const order = held ?? stepHeld ?? ids;
	useLayoutEffect(() => {
		shownOrder.current = order;
	}, [order]);

	const laneOrder = useSidebarLaneOrderStore((state) => state.order);
	const rows = useMemo(
		() =>
			recentRows(
				order,
				sidebarRows(pinnedWorkspaces, projects, sessionWorkspaces, laneOrder),
			),
		[order, pinnedWorkspaces, projects, sessionWorkspaces, laneOrder],
	);
	const isFolded = useTierCollapseStore((state) => state.collapsed.recent);
	const toggle = useTierCollapseStore((state) => state.toggle);
	useCopyRows("recent", isFolded ? null : rows);
	if (rows.length === 0) return null;
	return (
		<div
			data-fleet-recent-section=""
			className="[&_[data-fleet-row-name]]:-ml-0.5 [&_[data-fleet-row-prefix]]:hidden"
			onPointerEnter={() => setHeld(order)}
			onPointerLeave={() => setHeld(null)}
		>
			<div data-fleet-section="recent">
				<DashboardSidebarSectionHeader
					label={isFolded ? `Recent ${rows.length}` : "Recent"}
					isCollapsed={isFolded}
					onToggle={() => toggle("recent")}
				/>
			</div>
			<DashboardSidebarCollapsible isCollapsed={isFolded}>
				{rows.map((workspace) => (
					<div key={workspace.id} {...{ [RECENT_ROW_ATTRIBUTE]: workspace.id }}>
						<DashboardSidebarWorkspaceItem
							workspace={workspace}
							indentation="top-level"
							pinnedContext={workspace}
							onHoverCardOpen={onWorkspaceHover}
						/>
					</div>
				))}
			</DashboardSidebarCollapsible>
		</div>
	);
}
