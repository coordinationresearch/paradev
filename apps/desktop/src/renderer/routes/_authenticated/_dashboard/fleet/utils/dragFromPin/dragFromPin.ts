import { DRAG_ACTIVATION_DISTANCE_PX } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/hooks/useSidebarDnd/constants";
import { putRowAt } from "../rowInPlace";

const mouse = (type: string, { clientX, clientY }: MouseEvent) =>
	new MouseEvent(type, {
		clientX,
		clientY,
		button: 0,
		buttons: 1,
		bubbles: true,
		cancelable: true,
		view: window,
	});

/**
 * Dragging a pinned header drags its project. dnd-kit can only pick up the row
 * in the list, so once the press has moved far enough to be a drag, the row is
 * scrolled to where the pinned copy is and gets the press.
 */
export function dragFromPin(press: MouseEvent, pin: HTMLElement, row: Element) {
	const handle = row.querySelector<HTMLElement>(
		'[aria-roledescription="sortable"]:not([aria-disabled="true"])',
	);
	const scroller = row.closest<HTMLElement>(".overflow-y-auto");
	if (press.button !== 0 || !handle || !scroller) return;
	const headerInset =
		handle.getBoundingClientRect().top - row.getBoundingClientRect().top;
	const top = pin.getBoundingClientRect().top - headerInset;
	const stop = () => {
		document.removeEventListener("mousemove", onMove);
		document.removeEventListener("mouseup", stop);
	};
	const onMove = (move: MouseEvent) => {
		const isReleased = (move.buttons & 1) === 0;
		if (isReleased) return stop();
		const travel = Math.hypot(
			move.clientX - press.clientX,
			move.clientY - press.clientY,
		);
		// dnd-kit starts past this distance, not at it.
		if (travel <= DRAG_ACTIVATION_DISTANCE_PX) return;
		stop();
		putRowAt(scroller, row as HTMLElement, top);
		handle.dispatchEvent(mouse("mousedown", press));
		document.dispatchEvent(mouse("mousemove", move));
	};
	document.addEventListener("mousemove", onMove);
	document.addEventListener("mouseup", stop);
}
