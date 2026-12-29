import { cn } from "@superset/ui/utils";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFrameStackStore } from "renderer/commandPalette/core/frames";
import { useKnownHosts } from "renderer/hooks/known-hosts/useKnownHosts";
import {
	useTitleBarMainSlot,
	useTitleBarSideSlot,
} from "renderer/routes/_authenticated/_dashboard/providers/TitleBarSlotsProvider";
import { useFleetQueue } from "../../hooks/useFleetQueue";
import { useGridSlots } from "../../hooks/useGridSlots";
import { useLoadedBehind } from "../../hooks/useLoadedBehind";
import { useOpenFromGrid } from "../../hooks/useOpenFromGrid";
import { useCardRepliesStore } from "../../utils/cardReplies";
import { gridAction, steppedSlot } from "../../utils/gridKeys";
import { useGridPinsStore } from "../../utils/gridPins";
import { gridBindings, useGridShownStore } from "../../utils/gridShortcuts";
import { useGridSlotsStore } from "../../utils/gridSlots";
import { useGridSwapStore } from "../../utils/gridSwap";
import { useNewWorkspaceOverlayStore } from "../../utils/newWorkspaceOverlay";
import { parkedItem } from "../../utils/queue";
import { swallow, swallowHeld } from "../../utils/swallowHeld";
import { focusedTileId, focusTile } from "../../utils/tileFocus";
import { FleetGridCard } from "../FleetGridCard";
import { EmptyTile, FleetTile, type TileHandle } from "../FleetTile";
import { NextBar } from "./components/NextBar";

const MOVE = { duration: 0.42, ease: [0.22, 1, 0.36, 1] } as const;

/** Text the user can take back a letter of, so ⌘Z is the user's there. */
const hasOwnUndo = (target: EventTarget | null) =>
	target instanceof HTMLTextAreaElement &&
	!target.classList.contains("xterm-helper-textarea") &&
	target.value !== "";

/** Brings back the last session the user answered or skipped, and its answer if it can still be stopped. */
function goBack(): boolean {
	const [last] = useGridSlotsStore.getState().left;
	if (!last) return false;
	const { replies, undo } = useCardRepliesStore.getState();
	const isCounting = replies[last.workspaceId]?.status === "counting";
	if (isCounting) undo(last.workspaceId);
	useGridSlotsStore.getState().back(last.how === "sent" && !isCounting);
	if (last.slot === 0) focusTile(last.workspaceId);
	return true;
}

/**
 * The session that needs the user first, live, and the next three as cards the user can
 * answer. An answer brings the next
 * one in. Drawn flat like the rest of the shell, with its names in the top row
 * and its keys behind a "?".
 */
export function FleetGrid() {
	const { ranked, items, workspaces, now } = useFleetQueue();
	const slots = useGridSlots({ ranked, items, now });
	const { hosts } = useKnownHosts();
	const hostName = useCallback(
		(hostId: string) =>
			hosts.find((host) => host.machineId === hostId)?.name ?? "Unknown Mac",
		[hosts],
	);

	const mainBar = useTitleBarMainSlot();
	const [column, setColumn] = useState<HTMLElement | null>(null);
	const nextBar = useTitleBarSideSlot(column);

	const open = useOpenFromGrid();
	const bringUp = useCallback((workspaceId: string) => {
		useGridSlotsStore.getState().bringUp(workspaceId);
		focusTile(workspaceId);
	}, []);
	const unpin = useGridPinsStore((state) => state.unpin);
	const tiles = useRef(new Map<string, TileHandle>());
	const onHandle = useCallback((workspaceId: string, handle: TileHandle) => {
		tiles.current.set(workspaceId, handle);
		// A card the user brought up leaves after the big session is there.
		return () => {
			if (tiles.current.get(workspaceId) === handle)
				tiles.current.delete(workspaceId);
		};
	}, []);

	const left = useGridSlotsStore((state) => state.left[0]);
	useEffect(() => {
		useGridShownStore.setState({ isShown: true });
		return () => useGridShownStore.setState({ isShown: false });
	}, []);
	const canUndo = useCardRepliesStore(
		({ replies }) => !!left && replies[left.workspaceId]?.status === "counting",
	);
	useEffect(() => {
		useGridShownStore.setState({ canUndo });
		return () => useGridShownStore.setState({ canUndo: false });
	}, [canUndo]);

	// The one the user answered may have had the cursor, and is leaving with it.
	const main = slots[0] ?? null;
	useEffect(() => {
		if (main === null) return;
		const focused = focusedTileId();
		const isNowhere = document.activeElement === document.body;
		if (isNowhere || (left && focused === left.workspaceId && focused !== main))
			focusTile(main);
	}, [main, left]);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			const action = gridAction(event, gridBindings());
			if (!action) return;
			// ⌘Return in a hover card's reply box sends what the user typed there.
			if (
				event.target instanceof Element &&
				event.target.closest("[data-fleet-card]")
			)
				return;
			// Over the grid, the keys are New Workspace's: ⌘Return sends and opens.
			if (useNewWorkspaceOverlayStore.getState().intent) return;
			if (useFrameStackStore.getState().open) return;

			const focused = focusedTileId();
			if (action.type === "answer") {
				const id = focused ?? main;
				if (event.repeat || !id || !tiles.current.get(id)?.answer()) return;
				swallow(event);
				event.stopImmediatePropagation();
				swallowHeld(event);
				return;
			}
			if (action.type === "back") {
				if (event.repeat || hasOwnUndo(event.target) || !goBack()) return;
				event.preventDefault();
				event.stopImmediatePropagation();
				return;
			}

			event.preventDefault();
			event.stopImmediatePropagation();
			if (event.repeat) return;
			if (action.type === "focus") {
				const id = slots[action.slot];
				if (!id || !tiles.current.has(id)) return;
				if (action.slot === 0) focusTile(id);
				else bringUp(id);
			} else if (action.type === "tile") {
				const live = slots.map((id) =>
					id && tiles.current.has(id) ? id : null,
				);
				const from = live.indexOf(focused);
				const slot = steppedSlot(live, from === -1 ? null : from, action.step);
				const id = slot === null ? null : live[slot];
				if (id) focusTile(id);
			} else if (action.type === "skip") {
				const item = items.get(focused ?? main ?? "");
				if (item) useGridSlotsStore.getState().leave(item, "skipped");
			} else if (action.type === "open") {
				tiles.current.get(focused ?? main ?? "")?.open();
			} else if (main) {
				const tile = tiles.current.get(main);
				if (action.type === "flip") tile?.flip?.();
				else tile?.step?.(action.step);
			}
		};
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [slots, main, items, bringUp]);

	const shown = useMemo(
		() => new Set(slots.filter((id) => id !== null)),
		[slots],
	);
	useEffect(() => {
		useGridSwapStore.setState({
			isOn: true,
			shown,
			canShow: (id) => workspaces.has(id),
		});
	}, [shown, workspaces]);
	useEffect(() => {
		const unsubscribe = useFrameStackStore.subscribe((state, before) => {
			if (!state.open || before.open) return;
			useGridSwapStore.setState({ opensFull: false, placed: null });
		});
		return () => {
			unsubscribe();
			useGridSwapStore.setState({ isOn: false, placed: null });
		};
	}, []);

	const pick = useGridSlotsStore((state) => state.pick);
	const starting = useGridSlotsStore((state) => state.starting);
	useEffect(() => {
		if (!ranked || pick === null) return;
		const { arrived, release } = useGridSlotsStore.getState();
		const workspace = workspaces.get(pick);
		if (!starting[pick]) {
			if (!workspace || workspace.archivedAt != null) release(pick);
		} else if (workspace && starting[pick] === "created") {
			arrived(pick);
			if (document.activeElement === document.body) focusTile(pick);
		}
	}, [ranked, workspaces, pick, starting]);

	const behind = useLoadedBehind(slots, items, left?.workspaceId ?? null);
	// Moving a page's frame in the document reloads it, so the order never changes.
	const bigOnes = [main, ...behind].toSorted((a, b) =>
		(a ?? "") < (b ?? "") ? -1 : 1,
	);

	const placeOf = (slot: number, id = slots[slot] ?? null) => {
		const isStarting = id !== null && starting[id] !== undefined;
		const workspace =
			id === null || isStarting ? undefined : workspaces.get(id);
		const item =
			id === null
				? undefined
				: (items.get(id) ?? (workspace && parkedItem(workspace, now)));
		if (item && workspace) {
			const props = {
				item,
				workspace,
				hostName: hostName(item.hostId),
				onOpen: open,
				onHandle,
			};
			return slot === 0 ? (
				<FleetTile isShown={id === main} bar={mainBar} {...props} />
			) : (
				<FleetGridCard slot={slot} onBringUp={bringUp} {...props} />
			);
		}
		const isLost = id !== null && ranked !== null && !isStarting;
		if (slot > 0 && !isStarting && !isLost) return null;
		return (
			<>
				{slot === 0 &&
					id === main &&
					mainBar &&
					createPortal(<div className="drag flex-1" />, mainBar)}
				<EmptyTile
					note={
						isStarting
							? "Starting a new session…"
							: isLost
								? "The pinned session isn't on a Mac that answers"
								: ranked
									? "Nothing waiting"
									: "Reading every Mac…"
					}
					onUnpin={isLost ? () => unpin(slot) : undefined}
				/>
			</>
		);
	};

	return (
		<div className="flex h-full w-full min-w-0">
			<div className="relative min-w-0 flex-1">
				{bigOnes.map((id) => (
					<div
						key={id ?? "empty"}
						inert={id !== main}
						className={cn(
							"absolute inset-0",
							// A button's transition also holds its visibility for a moment.
							id !== main && "invisible opacity-0",
						)}
					>
						{placeOf(0, id)}
					</div>
				))}
			</div>
			<MotionConfig reducedMotion="user" transition={MOVE}>
				<div
					ref={setColumn}
					className="relative flex w-[clamp(280px,24%,340px)] shrink-0 flex-col overflow-hidden border-border border-l"
				>
					{left?.how === "failed" && (
						<p className="shrink-0 px-3 pb-2 text-destructive text-xs leading-4">
							{left.reason}
						</p>
					)}
					<AnimatePresence initial={false} mode="popLayout">
						{[1, 2, 3].map((slot) => (
							<motion.div
								key={slots[slot] ?? `empty-${slot}`}
								layout="position"
								initial={{ opacity: 0, y: 28 }}
								animate={{ opacity: 1, y: 0 }}
								exit={{ opacity: 0, transition: { duration: 0.12 } }}
								className="flex min-h-0 flex-col border-border not-first:border-t"
							>
								{placeOf(slot)}
							</motion.div>
						))}
					</AnimatePresence>
				</div>
			</MotionConfig>
			{nextBar &&
				createPortal(
					<NextBar
						onBack={goBack}
						onKeysClosed={() => main && focusTile(main)}
					/>,
					nextBar,
				)}
		</div>
	);
}
