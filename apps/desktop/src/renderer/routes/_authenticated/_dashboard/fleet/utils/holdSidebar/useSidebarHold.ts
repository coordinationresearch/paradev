import {
	type PointerEventHandler,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { holdSidebar } from "./holdSidebar";

/** How long after the pointer leaves the sidebar its order settles. */
export const SETTLE_MS = 1000;

/** Whether the pointer is off the sidebar, and off any menu or card opened from it. */
export function isOffSidebar(
	target: Pick<Element, "closest">,
	sidebar: Pick<Element, "contains">,
): boolean {
	return (
		!sidebar.contains(target as Element) &&
		target.closest("[data-radix-popper-content-wrapper]") === null
	);
}

/**
 * `sorted` held still while the pointer is over the sidebar, through
 * `holdSidebar`, and settled `SETTLE_MS` after it leaves. Spread the pointer
 * handlers on the sidebar's outer element.
 *
 * A drag lets go of the hold: a drop writes every folder's rows on screen as
 * that folder's members, so a row held in the folder it just left would be
 * filed back there. `setDragging` takes the drag's start and end.
 *
 * A menu that closes under the pointer takes the leave event with it, so the
 * first thing the pointer meets off the sidebar counts as leaving too.
 *
 * `isHeld` is for the rows outside `sorted`, in every sort mode.
 */
export function useSidebarHold(
	sorted: DashboardSidebarProject[],
	enabled: boolean,
): {
	shown: DashboardSidebarProject[];
	isHeld: boolean;
	onPointerEnter: PointerEventHandler;
	onPointerLeave: PointerEventHandler;
	setDragging: (dragging: boolean) => void;
} {
	const [hovered, setHovered] = useState(false);
	const [dragging, setDragging] = useState(false);
	const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
	const clear = useCallback(() => {
		if (settle.current) clearTimeout(settle.current);
		settle.current = null;
	}, []);
	useEffect(() => clear, [clear]);
	const sidebar = useRef<Element | null>(null);
	const onPointerEnter = useCallback<PointerEventHandler>(
		(event) => {
			clear();
			sidebar.current = event.currentTarget;
			setHovered(true);
		},
		[clear],
	);
	const onPointerLeave = useCallback(() => {
		clear();
		settle.current = setTimeout(() => setHovered(false), SETTLE_MS);
	}, [clear]);
	useEffect(() => {
		if (!hovered) return;
		const onPointerOver = ({ target }: PointerEvent) => {
			if (settle.current || !sidebar.current) return;
			if (target instanceof Element && isOffSidebar(target, sidebar.current))
				onPointerLeave();
		};
		document.addEventListener("pointerover", onPointerOver, true);
		return () =>
			document.removeEventListener("pointerover", onPointerOver, true);
	}, [hovered, onPointerLeave]);

	const isHeld = hovered && !dragging;
	const holding = isHeld && enabled;
	const last = useRef<DashboardSidebarProject[] | null>(null);
	const shown = useMemo(
		() => (holding ? holdSidebar(last.current, sorted) : sorted),
		[holding, sorted],
	);
	useLayoutEffect(() => {
		last.current = shown;
	}, [shown]);
	return { shown, isHeld, onPointerEnter, onPointerLeave, setDragging };
}
