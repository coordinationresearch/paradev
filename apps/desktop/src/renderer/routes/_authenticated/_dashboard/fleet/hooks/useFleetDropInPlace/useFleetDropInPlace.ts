import { useDndMonitor } from "@dnd-kit/core";
import { useCallback, useEffect, useRef } from "react";

/** Longer than the 150 ms the projects take to unfold after a drag. */
const HOLD_MS = 300;
/** Clear of the list's faded top and bottom edges. */
const EDGE_PX = 48;

function projectRow(projectId: string): HTMLElement | null {
	return document.querySelector<HTMLElement>(
		`[data-fleet-project="${CSS.escape(projectId)}"]`,
	);
}

/**
 * Every project folds during a project drag, so the list unfolds at the drop
 * and used to push the dropped project out of sight. This scrolls the list as
 * it unfolds, so the project (or the folded Hidden header it went into) stays
 * where it was let go.
 */
export function useFleetDropInPlace() {
	const frame = useRef(0);
	const stop = useCallback(() => cancelAnimationFrame(frame.current), []);
	useEffect(() => stop, [stop]);

	useDndMonitor({
		onDragStart: stop,
		onDragEnd: ({ active }) => {
			const projectId = String(active.id);
			const dropTop = active.rect.current.translated?.top;
			const list = projectRow(projectId)?.closest(".overflow-y-auto");
			if (!list || dropTop === undefined) return;
			const bounds = list.getBoundingClientRect();
			const top = Math.min(
				Math.max(dropTop, bounds.top + EDGE_PX),
				bounds.bottom - EDGE_PX,
			);
			const until = performance.now() + HOLD_MS;
			const hold = () => {
				const landed =
					projectRow(projectId) ??
					list.querySelector('[data-fleet-tier="hidden"]');
				if (landed) list.scrollTop += landed.getBoundingClientRect().top - top;
				if (performance.now() < until)
					frame.current = requestAnimationFrame(hold);
			};
			frame.current = requestAnimationFrame(hold);
		},
	});
}
