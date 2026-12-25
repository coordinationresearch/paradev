import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useKnownHosts } from "renderer/hooks/known-hosts/useKnownHosts";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useFleetQueue } from "../../hooks/useFleetQueue";
import { focusedWorkspaceId, useTileSlots } from "../../hooks/useTileSlots";
import { gridAction } from "../../utils/gridKeys";
import { useNewWorkspaceOverlayStore } from "../../utils/newWorkspaceOverlay";
import { asksUser, type QueueItem } from "../../utils/queue";
import { EmptyTile, FleetTile, focusTileTerminal } from "../FleetTile";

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
	const navigate = useNavigate();
	const { ranked, items, workspaces, now } = useFleetQueue();
	const { slots, skip } = useTileSlots({ ranked, items, now });
	const { hosts } = useKnownHosts();
	const hostName = useCallback(
		(hostId: string) =>
			hosts.find((host) => host.machineId === hostId)?.name ?? "Unknown Mac",
		[hosts],
	);

	const terminals = useRef(new Map<string, string | null>());
	const onTerminal = useCallback(
		(workspaceId: string, terminalId: string | null) => {
			terminals.current.set(workspaceId, terminalId);
		},
		[],
	);
	const open = useCallback(
		(workspaceId: string) => {
			const terminalId = terminals.current.get(workspaceId);
			void navigateToWorkspace(
				workspaceId,
				navigate,
				terminalId ? { search: { terminalId } } : undefined,
			);
		},
		[navigate],
	);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			const action = gridAction(event);
			if (!action) return;
			// Over the grid, ⌘Return is New Workspace's: it sends and opens.
			if (
				action.type === "open" &&
				useNewWorkspaceOverlayStore.getState().intent
			) {
				return;
			}
			event.preventDefault();
			event.stopImmediatePropagation();
			if (event.repeat) return;
			if (action.type === "focus") {
				const workspaceId = slots[action.slot];
				const terminalId = workspaceId && terminals.current.get(workspaceId);
				if (terminalId) focusTileTerminal(terminalId);
				return;
			}
			const focused = focusedWorkspaceId();
			if (!focused) return;
			if (action.type === "open") open(focused);
			else skip(focused);
		};
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [slots, open, skip]);

	const shown = useMemo(
		() => new Set(slots.filter((id) => id !== null)),
		[slots],
	);
	const line = ranked ? summary(ranked, shown, hostName) : null;

	return (
		<div className="flex h-full w-full min-w-0 flex-col gap-1.5 p-1.5">
			<div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-1.5">
				{slots.map((id, slot) => {
					const item = id === null ? undefined : items.get(id);
					const workspace = id === null ? undefined : workspaces.get(id);
					return item && workspace ? (
						<FleetTile
							key={item.id}
							slot={slot}
							item={item}
							workspace={workspace}
							hostName={hostName(item.hostId)}
							now={now}
							onOpen={open}
							onTerminal={onTerminal}
						/>
					) : (
						<EmptyTile
							// biome-ignore lint/suspicious/noArrayIndexKey: a slot is its position.
							key={`empty-${slot}`}
						/>
					);
				})}
			</div>
			<p className="shrink-0 px-1 text-[13px] text-muted-foreground">
				{line ? (
					<>
						<span className="text-foreground tabular-nums">{line.waiting}</span>
						{" more waiting on you"}
						{line.away}
					</>
				) : (
					"Reading every Mac…"
				)}
			</p>
		</div>
	);
}
