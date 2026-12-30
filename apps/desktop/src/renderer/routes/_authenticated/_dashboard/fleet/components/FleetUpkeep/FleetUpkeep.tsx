import { useMemo } from "react";
import type { UseHostWorkspacesResult } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider";
import {
	useHostWorkspacesReader,
	useHostWorkspacesSelector,
} from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { useFleetActionsStore } from "../../utils/fleetActions";
import { useFleetAsksStore } from "../../utils/fleetAsks";
import { useMacLoadsStore } from "../../utils/macLoads";
import { useAgentReads } from "./hooks/useAgentReads";
import { useDeadPaneClose } from "./hooks/useDeadPaneClose";
import { useFleetFiles } from "./hooks/useFleetFiles";
import { useGoneMacs } from "./hooks/useGoneMacs";
import { type ReadHost, useHostReadings } from "./hooks/useHostReadings";
import { useSavedCopyCleanup } from "./hooks/useSavedCopyCleanup";
import { useWaitingMessages } from "./hooks/useWaitingMessages";

/** Each Mac with a workspace, as "hostId url" lines; cloud sandboxes left out. */
function hostLines({ workspaces, cache }: UseHostWorkspacesResult): string {
	const lines = new Set<string>();
	for (const { hostId } of workspaces) {
		if (cache.isSandboxHost(hostId)) continue;
		const url = cache.resolveHostUrl(hostId);
		if (url) lines.add(`${hostId} ${url}`);
	}
	return [...lines].sort().join("\n");
}

/**
 * The fork's own upkeep, mounted once per window: keeps each Mac's live
 * terminal list, closes panes whose terminal is gone, opens the pages Fleet
 * asks for, opens a new workspace's sidebar, reports which workspaces show a
 * page, keeps the prepared actions and their words, the questions Take can
 * answer and the other Macs' loads and which of them are gone, deletes the
 * saved copies of workspaces that are gone, and sends the messages that waited
 * for a Mac. Draws nothing.
 */
export function FleetUpkeep() {
	const collections = useCollections();
	const readWorkspaces = useHostWorkspacesReader();
	const lines = useHostWorkspacesSelector(hostLines);
	const hosts = useMemo<ReadHost[]>(
		() =>
			lines
				.split("\n")
				.filter(Boolean)
				.map((line) => {
					const [hostId = "", hostUrl = ""] = line.split(" ");
					return { hostId, hostUrl };
				}),
		[lines],
	);
	useHostReadings(hosts);
	useDeadPaneClose(collections, readWorkspaces);
	useFleetFiles(collections);
	useSavedCopyCleanup();
	useAgentReads();
	useGoneMacs();
	useWaitingMessages(hosts, readWorkspaces);
	electronTrpc.window.onFleetActions.useSubscription(undefined, {
		onData: useFleetActionsStore.getState().setActions,
	});
	electronTrpc.window.onFleetWords.useSubscription(undefined, {
		onData: useFleetActionsStore.getState().setFile,
	});
	electronTrpc.window.onFleetAsks.useSubscription(undefined, {
		onData: (asks) => useFleetAsksStore.getState().setAsks(asks),
	});
	electronTrpc.window.onFleetLoads.useSubscription(undefined, {
		onData: useMacLoadsStore.getState().setLoads,
	});
	return null;
}
