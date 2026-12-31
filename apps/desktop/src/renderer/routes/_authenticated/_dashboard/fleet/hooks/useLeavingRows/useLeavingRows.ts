import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { isMovedByHand } from "../../utils/handMoves";
import {
	keepPlaces,
	type LeavingRows,
	NOT_LEAVING,
	nextLeaving,
	type RowSpot,
	rowSpots,
	type SidebarRows,
} from "../../utils/leavingRows";
import type { LeavingNow } from "../../utils/leavingRowsContext";
import { useRowPlacesStore } from "../../utils/rowPlaces";

const NO_SPOTS: ReadonlyMap<string, RowSpot> = new Map();

function isRowOnScreen(id: string): boolean {
	const { lanes, copies } = useRowPlacesStore.getState();
	return [lanes, copies.priority, copies.queue].some((ids) => ids.includes(id));
}

/**
 * A row whose status changes stays in its old place for 5 seconds with its new
 * status on it, fading, and then goes to its new one. It
 * keeps what every section sorts by as it was, so each of them holds the row's
 * place with no rule of its own. A row that isn't on screen moves at once, so a
 * question shows as soon as it is asked.
 *
 * While the pointer `isHeld` over the sidebar no row leaves its place. It
 * `isOff` in a drag and while the lists are hidden: every row is in its own.
 */
export function useLeavingRows(
	{ groups, pinnedWorkspaces, sessionWorkspaces, sessionChildren }: SidebarRows,
	{
		isHeld,
		isOff,
		lingerMs,
	}: { isHeld: boolean; isOff: boolean; lingerMs?: number },
): { shown: SidebarRows; leavingNow: LeavingNow | null } {
	const [tick, setTick] = useState(0);
	const last = useRef<{ leaving: LeavingRows; spots: typeof NO_SPOTS }>({
		leaving: NOT_LEAVING,
		spots: NO_SPOTS,
	});
	const settled = useMemo(
		() => ({ groups, pinnedWorkspaces, sessionWorkspaces, sessionChildren }),
		[groups, pinnedWorkspaces, sessionWorkspaces, sessionChildren],
	);
	const spots = useMemo(() => rowSpots(settled), [settled]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a tick is a row's time running out.
	const leaving = useMemo(
		() =>
			isOff
				? NOT_LEAVING
				: nextLeaving({
						leaving: last.current.leaving,
						before: last.current.spots,
						after: spots,
						now: Date.now(),
						lingerMs,
						isPaused: isHeld,
						isOnScreen: isRowOnScreen,
						isMovedByHand,
					}),
		[spots, isHeld, isOff, lingerMs, tick],
	);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a tick that came before its time, by a clock set back, needs another.
	useEffect(() => {
		if (leaving.size === 0 || isHeld) return;
		const next = Math.min(...[...leaving.values()].map(({ until }) => until));
		const timer = setTimeout(
			() => setTick((count) => count + 1),
			Math.max(0, next - Date.now()),
		);
		return () => clearTimeout(timer);
	}, [leaving, isHeld, tick]);

	const placed = useMemo(() => {
		if (leaving.size === 0) return { shown: settled, leavingNow: null };
		return {
			shown: keepPlaces(settled, leaving, spots),
			leavingNow: {
				settled,
				spots: new Map([...spots].filter(([id]) => leaving.has(id))),
			},
		};
	}, [settled, spots, leaving]);
	useLayoutEffect(() => {
		// The next row to leave does so from where it is shown now, among the ones that wait.
		const { shown } = placed;
		last.current = {
			leaving,
			spots: shown === settled ? spots : rowSpots(shown),
		};
	}, [leaving, settled, spots, placed]);
	return placed;
}
