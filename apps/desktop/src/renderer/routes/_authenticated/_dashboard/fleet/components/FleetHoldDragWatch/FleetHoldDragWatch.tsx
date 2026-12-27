import { useDndMonitor } from "@dnd-kit/core";

/**
 * Tells the sidebar's hold when a drag starts and ends (`useSidebarHold`).
 * Renders nothing; it sits inside the sidebar's DndContext.
 */
export function FleetHoldDragWatch({
	onDragging,
}: {
	onDragging: (dragging: boolean) => void;
}) {
	useDndMonitor({
		onDragStart: () => onDragging(true),
		onDragEnd: () => onDragging(false),
		onDragCancel: () => onDragging(false),
	});
	return null;
}
