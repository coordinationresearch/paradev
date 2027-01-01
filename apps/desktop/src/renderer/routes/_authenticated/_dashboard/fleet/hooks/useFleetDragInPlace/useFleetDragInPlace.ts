import { useDndMonitor } from "@dnd-kit/core";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useDashboardSidebarDnd } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/hooks/useSidebarDnd";
import { clearRoom, putRowAt } from "../../utils/rowInPlace";

/** How long the room a drag added takes to close after the drop. */
const CLOSE_MS = 180;
/** A drop's writes can reach the list late, so it is watched this long, then until it holds still. */
const MIN_HOLD_MS = 400;
const STILL_FRAMES = 12;
const MAX_HOLD_MS = 2000;
/** Clear of the list's faded top and bottom edges. */
const EDGE_PX = 48;

interface Hold {
	projectId: string;
	scroller: HTMLElement;
	top: number;
}

const rowOf = (scroller: HTMLElement, projectId: string) =>
	scroller.querySelector<HTMLElement>(
		`[data-fleet-project="${CSS.escape(projectId)}"]`,
	) ?? scroller.querySelector<HTMLElement>('[data-fleet-tier="hidden"]');

/**
 * Every project folds during a project drag and unfolds at the drop. This
 * keeps the held project under the pointer through both: the list folds around
 * it, and unfolds around where it was let go. A project dropped in the folded
 * Hidden tier leaves that header in its place.
 */
export function useFleetDragInPlace() {
	const isDragging = useDashboardSidebarDnd().activeType === "project";
	const hold = useRef<Hold | null>(null);
	const release = useRef<(() => void) | null>(null);
	useEffect(() => () => release.current?.(), []);

	useDndMonitor({
		onDragStart: ({ active }) => {
			release.current?.();
			const projectId = String(active.id);
			const row = document.querySelector<HTMLElement>(
				`[data-fleet-project="${CSS.escape(projectId)}"]`,
			);
			const scroller = row?.closest<HTMLElement>(".overflow-y-auto");
			hold.current =
				row && scroller
					? { projectId, scroller, top: row.getBoundingClientRect().top }
					: null;
		},
		onDragEnd: ({ active }) => {
			const top = active.rect.current.translated?.top;
			if (!hold.current || top === undefined) return;
			const view = hold.current.scroller.getBoundingClientRect();
			hold.current.top = Math.min(
				Math.max(top, view.top + EDGE_PX),
				view.bottom - EDGE_PX,
			);
		},
	});

	const settle = useCallback(({ projectId, scroller, top }: Hold) => {
		const start = performance.now();
		const room = scroller.clientHeight;
		let still = 0;
		let height = -1;
		let frame = 0;
		const stop = () => {
			cancelAnimationFrame(frame);
			scroller.removeEventListener("wheel", stop);
			scroller.removeEventListener("pointerdown", stop);
			clearRoom(scroller);
			release.current = null;
		};
		const step = () => {
			const elapsed = performance.now() - start;
			const left = Math.max(0, 1 - elapsed / CLOSE_MS);
			const row = rowOf(scroller, projectId);
			if (row) putRowAt(scroller, row, top, room * left ** 3);
			still = scroller.scrollHeight === height ? still + 1 : 0;
			height = scroller.scrollHeight;
			const isSettled = elapsed > MIN_HOLD_MS && still >= STILL_FRAMES;
			if (isSettled || elapsed > MAX_HOLD_MS) return stop();
			frame = requestAnimationFrame(step);
		};
		scroller.addEventListener("wheel", stop, { passive: true });
		scroller.addEventListener("pointerdown", stop);
		release.current = stop;
		step();
	}, []);

	useLayoutEffect(() => {
		const held = hold.current;
		if (!held) return;
		if (!isDragging) {
			hold.current = null;
			settle(held);
			return;
		}
		const row = rowOf(held.scroller, held.projectId);
		if (row) putRowAt(held.scroller, row, held.top);
	}, [isDragging, settle]);
}
