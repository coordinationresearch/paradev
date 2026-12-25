import { cn } from "@superset/ui/utils";
import { type ReactNode, useEffect, useState } from "react";
import { useTerminalAgentBindings } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { useWorkspaceTerminalSessions } from "renderer/hooks/host-service/useWorkspaceTerminalSessions";
import type { HostWorkspaceItem } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { useRemoteHostStatus } from "renderer/routes/_authenticated/_dashboard/workspace/hooks/useRemoteHostStatus";
import { WorkspaceProvider } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceProvider";
import { useFleetProjectName } from "../../hooks/useFleetProjectName";
import { gridPicks, pickTerminal } from "../../utils/pickTerminal";
import type { QueueItem } from "../../utils/queue";
import { FleetTileHeader } from "./components/FleetTileHeader";
import { TileTerminal } from "./components/TileTerminal";

function Note({ children }: { children: ReactNode }) {
	return (
		<div className="flex h-full w-full items-center justify-center text-muted-foreground text-sm">
			{children}
		</div>
	);
}

export function EmptyTile() {
	return (
		<div className="min-h-0 min-w-0 rounded-md border border-border border-dashed">
			<Note>Nothing waiting</Note>
		</div>
	);
}

function TileBody({
	workspaceId,
	onTerminal,
}: {
	workspaceId: string;
	onTerminal: (workspaceId: string, terminalId: string | null) => void;
}) {
	const bindings = useTerminalAgentBindings(workspaceId);
	const { data, isError } = useWorkspaceTerminalSessions(workspaceId);
	const [terminalId, setTerminalId] = useState<string | null>(
		() => gridPicks.get(workspaceId) ?? null,
	);
	const picked = data
		? pickTerminal({
				current: terminalId,
				sessions: data.sessions,
				bindings: bindings.values(),
			})
		: terminalId;
	useEffect(() => {
		setTerminalId(picked);
		gridPicks.set(workspaceId, picked);
		onTerminal(workspaceId, picked);
	}, [onTerminal, workspaceId, picked]);

	if (picked) {
		return (
			<TileTerminal
				key={picked}
				workspaceId={workspaceId}
				terminalId={picked}
			/>
		);
	}
	if (data) return <Note>No live terminal</Note>;
	return <Note>{isError ? "Couldn't read its terminals" : "Connecting…"}</Note>;
}

/** Minutes since the tile's Mac stopped answering, or null while it answers. */
function useMinutesUnreachable(reachable: boolean, now: number): number | null {
	const [since, setSince] = useState<number | null>(null);
	useEffect(() => setSince(reachable ? null : Date.now()), [reachable]);
	if (reachable) return null;
	return since === null ? 0 : Math.max(0, Math.floor((now - since) / 60_000));
}

export function FleetTile({
	slot,
	item,
	workspace,
	hostName,
	now,
	onOpen,
	onTerminal,
}: {
	slot: number;
	item: QueueItem;
	workspace: HostWorkspaceItem;
	hostName: string;
	now: number;
	onOpen: (workspaceId: string) => void;
	onTerminal: (workspaceId: string, terminalId: string | null) => void;
}) {
	const host = useRemoteHostStatus(workspace);
	const projectName = useFleetProjectName(workspace.projectId);
	const unreachable = useMinutesUnreachable(item.reachable, now);

	return (
		<section
			data-fleet-workspace={item.id}
			aria-label={item.title}
			className="group flex min-h-0 min-w-0 flex-col overflow-hidden rounded-md border border-border bg-background focus-within:border-ring focus-within:ring-1 focus-within:ring-ring"
		>
			<FleetTileHeader
				slot={slot}
				item={item}
				projectName={projectName}
				hostName={hostName}
				onOpen={onOpen}
			/>
			<div className="relative flex min-h-0 flex-1">
				<div
					className={cn(
						"flex min-h-0 min-w-0 flex-1",
						unreachable !== null && "opacity-40",
					)}
				>
					{host.status === "incompatible" ? (
						<Note>{hostName} is too old for this build</Note>
					) : (
						<WorkspaceProvider workspace={workspace}>
							<TileBody workspaceId={item.id} onTerminal={onTerminal} />
						</WorkspaceProvider>
					)}
				</div>
				{unreachable === null ? null : (
					<span className="absolute top-2 right-2 rounded bg-muted px-1.5 py-0.5 text-xs">
						{hostName} not reachable · {unreachable}m
					</span>
				)}
			</div>
		</section>
	);
}
