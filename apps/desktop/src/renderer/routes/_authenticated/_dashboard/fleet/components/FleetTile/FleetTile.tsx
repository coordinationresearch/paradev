import { cn } from "@superset/ui/utils";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFrameStackStore } from "renderer/commandPalette/core/frames";
import type { HostWorkspaceItem } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { ConnectionPill } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/components/HostConnectionPill/components/ConnectionPill";
import { useRemoteHostStatus } from "renderer/routes/_authenticated/_dashboard/workspace/hooks/useRemoteHostStatus";
import { WorkspaceProvider } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceProvider";
import { useFleetProjectName } from "../../hooks/useFleetProjectName";
import { useTileViews } from "../../hooks/useTileViews";
import { useGridPicksStore } from "../../utils/gridPicks";
import { MAX_PINS, useGridPinsStore } from "../../utils/gridPins";
import type { QueueItem } from "../../utils/queue";
import { useTileChoicesStore } from "../../utils/tileChoices";
import { focusTile, focusTileFrame } from "../../utils/tileFocus";
import { flippedView, steppedView } from "../../utils/tileViews";
import { FleetTileHeader } from "./components/FleetTileHeader";
import { TileBody } from "./components/TileBody";
import { TileNote } from "./components/TileNote";
import { TilePinButton } from "./components/TilePinButton";
import { TileSwapButton } from "./components/TileSwapButton";
import { TileViewSwitch } from "./components/TileViewSwitch";

/** What the grid's keys do to a tile. */
export interface TileHandle {
	step: (step: 1 | -1) => void;
	flip: () => void;
	open: () => void;
}

/** When the tile's Mac stopped answering, or null while it answers. */
function useUnreachableSince(reachable: boolean): number | null {
	const [since, setSince] = useState<number | null>(null);
	useEffect(() => setSince(reachable ? null : Date.now()), [reachable]);
	return since;
}

export function FleetTile({
	slot,
	item,
	workspace,
	hostName,
	onOpen,
	onHandle,
}: {
	slot: number;
	item: QueueItem;
	workspace: HostWorkspaceItem;
	hostName: string;
	/** Opens the session full size on what the tile shows. */
	onOpen: (
		workspaceId: string,
		terminalId: string | null,
		viewKey: string,
	) => void;
	onHandle: (workspaceId: string, handle: TileHandle | null) => void;
}) {
	const workspaceId = item.id;
	const host = useRemoteHostStatus(workspace);
	const projectName = useFleetProjectName(workspace.projectId);
	const unreachable = useUnreachableSince(item.reachable);
	const { views, view, choose } = useTileViews(workspaceId, item.stage);
	const terminalId = useRef<string | null>(null);
	const onTerminal = useCallback((id: string | null) => {
		terminalId.current = id;
	}, []);

	const pins = useGridPinsStore((state) => state.pins);
	const isPinned = pins[slot]?.workspaceId === workspaceId;
	const canPin = pins.filter((pin) => pin !== null).length < MAX_PINS;
	const togglePin = () => {
		const { pin, unpin } = useGridPinsStore.getState();
		if (isPinned) {
			choose(view.key);
			unpin(slot);
		} else {
			// Unpinning later gives the tile back to the queue.
			pin(slot, { workspaceId, view: view.key });
			useGridPicksStore.getState().release(workspaceId);
		}
	};

	const swapKeys = useHotkeyDisplay("OPEN_COMMAND_PALETTE").text;
	const setPaletteOpen = useFrameStackStore((state) => state.setOpen);
	const swap = () => {
		focusTileFrame(workspaceId);
		setPaletteOpen(true);
	};

	const show = useCallback(
		(key: string) => {
			// First what it shows now, so a flip comes back to it.
			choose(view.key);
			choose(key);
			focusTile(workspaceId, key);
		},
		[choose, workspaceId, view.key],
	);
	/** What the user's in stays on screen when the session's stage changes. */
	const keepView = () => choose(view.key);
	const open = useCallback(
		() => onOpen(workspaceId, terminalId.current, view.key),
		[onOpen, workspaceId, view.key],
	);
	useEffect(() => {
		onHandle(workspaceId, {
			step: (step) => show(steppedView(views, view.key, step).key),
			flip: () => {
				const last = useTileChoicesStore.getState().lastBeside[workspaceId];
				show(flippedView(views, view.key, last ?? null).key);
			},
			open,
		});
		return () => onHandle(workspaceId, null);
	}, [onHandle, workspaceId, views, view.key, show, open]);

	return (
		<section
			data-fleet-workspace={workspaceId}
			data-fleet-view={view.key}
			tabIndex={-1}
			aria-label={item.title}
			onFocus={keepView}
			className="group flex min-h-0 min-w-0 flex-col overflow-hidden rounded-md border border-border bg-background outline-none focus-within:border-ring focus-within:ring-1 focus-within:ring-ring"
		>
			<FleetTileHeader
				slot={slot}
				item={item}
				projectName={projectName}
				hostName={hostName}
				onOpen={open}
			>
				<TileViewSwitch views={views} view={view} onShow={show} />
				<TileSwapButton shortcut={swapKeys} onSwap={swap} />
				<TilePinButton
					isPinned={isPinned}
					canPin={canPin}
					onToggle={togglePin}
				/>
			</FleetTileHeader>
			<div className="relative flex min-h-0 flex-1">
				<div
					className={cn(
						"flex min-h-0 min-w-0 flex-1",
						unreachable !== null && "opacity-40",
					)}
				>
					{host.status === "incompatible" ? (
						<TileNote>{hostName} is too old for this build</TileNote>
					) : (
						<WorkspaceProvider workspace={workspace}>
							<TileBody
								workspaceId={workspaceId}
								view={view}
								isReachable={item.reachable}
								onShow={show}
								onEngage={keepView}
								onTerminal={onTerminal}
							/>
						</WorkspaceProvider>
					)}
				</div>
				{unreachable === null ? null : (
					<ConnectionPill
						className="top-3 px-2"
						label={`${hostName} is offline`}
						detail="It may be asleep, without internet, or not running Paradev. This connects by itself once it's back."
						hostName={null}
						downSince={unreachable}
						dialing
						onRetry={null}
					/>
				)}
			</div>
		</section>
	);
}
