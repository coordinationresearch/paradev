import { useCallback, useEffect, useMemo, useRef } from "react";
import { useFrameStackStore } from "renderer/commandPalette/core/frames";
import { useKnownHosts } from "renderer/hooks/known-hosts/useKnownHosts";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { useFleetQueue } from "../../hooks/useFleetQueue";
import { useOpenFromGrid } from "../../hooks/useOpenFromGrid";
import { useTileSlots } from "../../hooks/useTileSlots";
import { gridAction, steppedSlot } from "../../utils/gridKeys";
import { picksLine, useGridPicksStore } from "../../utils/gridPicks";
import { pinnedSlots, useGridPinsStore } from "../../utils/gridPins";
import { gridBindings, useGridShownStore } from "../../utils/gridShortcuts";
import { swapSlot, useGridSwapStore } from "../../utils/gridSwap";
import { useNewWorkspaceOverlayStore } from "../../utils/newWorkspaceOverlay";
import { asksUser, parkedItem, type QueueItem } from "../../utils/queue";
import { focusedTileId, focusTile } from "../../utils/tileFocus";
import { EmptyTile, FleetTile, type TileHandle } from "../FleetTile";

const SKIP_KEYS = "⇧⌘X";

/** The count of what waits beyond the tiles, then each Mac that doesn't answer. */
function summary(
	ranked: readonly QueueItem[],
	shown: ReadonlySet<string>,
	hostName: (hostId: string) => string,
): { waiting: number; away: string } {
	const waiting = ranked.filter(
		(item) => item.reachable && asksUser(item.stage) && !shown.has(item.id),
	).length;
	const away = new Map<string, number>();
	for (const item of ranked) {
		if (item.reachable) continue;
		away.set(item.hostId, (away.get(item.hostId) ?? 0) + 1);
	}
	return {
		waiting,
		away: [...away]
			.map(
				([hostId, count]) =>
					` · ${count} on ${hostName(hostId)}, not reachable`,
			)
			.join(""),
	};
}

/** Four live sessions from any Mac, the ones that need the user first. */
export function FleetGrid() {
	const { ranked, items, workspaces, now } = useFleetQueue();
	const { slots, skip } = useTileSlots({ ranked, items, now });
	const { hosts } = useKnownHosts();
	const hostName = useCallback(
		(hostId: string) =>
			hosts.find((host) => host.machineId === hostId)?.name ?? "Unknown Mac",
		[hosts],
	);

	const open = useOpenFromGrid();
	const unpin = useGridPinsStore((state) => state.unpin);
	const tiles = useRef(new Map<string, TileHandle>());
	const onHandle = useCallback(
		(workspaceId: string, handle: TileHandle | null) => {
			if (handle) tiles.current.set(workspaceId, handle);
			else tiles.current.delete(workspaceId);
		},
		[],
	);

	useEffect(() => {
		useGridShownStore.setState({ isShown: true });
		return () => useGridShownStore.setState({ isShown: false });
	}, []);

	/** The tile the user was last in, for a key pressed while nothing has the cursor. */
	const lastTile = useRef<string | null>(null);
	useEffect(() => {
		const onFocusIn = () => {
			lastTile.current = focusedTileId() ?? lastTile.current;
		};
		document.addEventListener("focusin", onFocusIn);
		return () => document.removeEventListener("focusin", onFocusIn);
	}, []);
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
			event.preventDefault();
			event.stopImmediatePropagation();
			if (event.repeat) return;
			// A pinned session no Mac answers for has a slot but no tile to act on.
			const live = slots.map((id) => (id && tiles.current.has(id) ? id : null));
			const goTo = (slot: number | null) => {
				const workspaceId = slot === null ? null : live[slot];
				if (!workspaceId) return;
				lastTile.current = workspaceId;
				focusTile(workspaceId);
			};
			const focused = focusedTileId();
			if (focused) lastTile.current = focused;
			if (action.type === "focus") {
				goTo(action.slot);
				return;
			}
			if (action.type === "tile") {
				const from = live.indexOf(focused ?? lastTile.current);
				goTo(steppedSlot(live, from === -1 ? null : from, action.step));
				return;
			}
			if (action.type === "skip") {
				if (!focused) return;
				const arrived = skip(focused);
				lastTile.current = arrived;
				if (arrived) focusTile(arrived);
				return;
			}
			if (action.type === "open") {
				if (focused) tiles.current.get(focused)?.open();
				return;
			}
			const id =
				focused ??
				(live.includes(lastTile.current) ? lastTile.current : null) ??
				live.find((slot) => slot !== null);
			const tile = id ? tiles.current.get(id) : undefined;
			if (action.type === "flip") tile?.flip();
			else tile?.step(action.step);
		};
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [slots, skip]);

	const shown = useMemo(
		() => new Set(slots.filter((id) => id !== null)),
		[slots],
	);

	// Read as the palette opens, before it takes the cursor from the tile.
	useEffect(
		() =>
			useFrameStackStore.subscribe((state, before) => {
				if (!state.open || before.open) return;
				const pins = pinnedSlots(useGridPinsStore.getState().pins);
				const slot = swapSlot(slots, focusedTileId() ?? lastTile.current, pins);
				useGridSwapStore.setState({
					slot,
					from: slots[slot] ?? null,
					shown,
					canShow: (id) => workspaces.has(id),
					opensFull: false,
					placed: null,
				});
			}),
		[slots, shown, workspaces],
	);
	useEffect(() => () => useGridSwapStore.setState({ slot: null }), []);

	const picks = useGridPicksStore((state) => state.picks);
	const starting = useGridPicksStore((state) => state.starting);
	useEffect(() => {
		if (!ranked) return;
		const { arrived, release } = useGridPicksStore.getState();
		for (const id of picks) {
			if (id === null) continue;
			const workspace = workspaces.get(id);
			if (!starting[id]) {
				if (!workspace || workspace.archivedAt != null) release(id);
			} else if (workspace && starting[id] === "created") {
				arrived(id);
				if (document.activeElement === document.body) focusTile(id);
			}
		}
	}, [ranked, workspaces, picks, starting]);

	const swapKeys = useHotkeyDisplay("OPEN_COMMAND_PALETTE").text;
	const kept = picksLine(picks, SKIP_KEYS);
	const line = ranked ? summary(ranked, shown, hostName) : null;

	return (
		<div className="flex h-full w-full min-w-0 flex-col gap-1.5 p-1.5">
			<div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-1.5">
				{slots.map((id, slot) => {
					const isStarting = id !== null && starting[id] !== undefined;
					const workspace =
						id === null || isStarting ? undefined : workspaces.get(id);
					const item =
						id === null
							? undefined
							: (items.get(id) ?? (workspace && parkedItem(workspace, now)));
					return item && workspace ? (
						<FleetTile
							key={item.id}
							slot={slot}
							item={item}
							workspace={workspace}
							hostName={hostName(item.hostId)}
							onOpen={open}
							onHandle={onHandle}
						/>
					) : (
						<EmptyTile
							// biome-ignore lint/suspicious/noArrayIndexKey: a slot is its position.
							key={`empty-${slot}`}
							isStarting={isStarting}
							onUnpin={id === null || !ranked ? undefined : () => unpin(slot)}
						/>
					);
				})}
			</div>
			<div className="flex shrink-0 justify-between gap-4 px-1 text-[13px] text-muted-foreground">
				<p className="truncate">
					{line ? (
						<>
							<span className="text-foreground tabular-nums">
								{line.waiting}
							</span>
							{" more waiting on you"}
							{line.away}
							{kept && ` · ${kept}`}
						</>
					) : (
						"Reading every Mac…"
					)}
				</p>
				<p className="shrink-0">
					{swapKeys} swaps a tile · {SKIP_KEYS} brings the next one waiting
				</p>
			</div>
		</div>
	);
}
