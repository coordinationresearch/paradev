import { useDroppable } from "@dnd-kit/core";
import { DashboardSidebarSectionHeader } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarSectionHeader";
import {
	projectGroupDropId,
	useDashboardSidebarDnd,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/hooks/useSidebarDnd";

/** A tier's header, which takes a dropped project even while folded. */
export function FleetTierHeader({
	groupId,
	label,
	isCollapsed,
	onToggle,
}: {
	groupId: string;
	label: string;
	isCollapsed: boolean;
	onToggle: () => void;
}) {
	const { activeType } = useDashboardSidebarDnd();
	const { setNodeRef, isOver } = useDroppable({
		id: projectGroupDropId(groupId),
		disabled: activeType !== "project",
	});
	return (
		<DashboardSidebarSectionHeader
			headerRef={setNodeRef}
			label={label}
			isCollapsed={isCollapsed}
			onToggle={onToggle}
			className={isOver ? "rounded-full bg-fill-hover" : undefined}
		/>
	);
}
