import type { WorkspaceStore } from "@superset/panes";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { HostWorkspaceItem } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useFleetSaid } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetSaid";
import { privatePageTitles } from "renderer/routes/_authenticated/_dashboard/fleet/utils/privatePageTitles";
import {
	lastReply,
	waitingPage,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/tabsByReply";
import type { StoreApi } from "zustand/vanilla";
import type { PaneViewerData } from "../../../../types";
import { TabsByReply } from "./utils/TabsByReply";

const REREAD_MS = 30_000;

/**
 * Keeps the panel's tabs in the order of the agent's last reply, with a tab for
 * each site it links. Gives the page that waits on the user.
 */
export function useTabsByReply(
	workspace: Pick<HostWorkspaceItem, "id" | "hostId" | "name">,
	store: StoreApi<WorkspaceStore<PaneViewerData>>,
): string | null {
	const { id, hostId, name } = workspace;
	const said = useFleetSaid(workspace, REREAD_MS);
	const utils = electronTrpc.useUtils();
	// The name carries the stage, which changes with each reply.
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new name is news.
	useEffect(() => {
		void utils.window.getFleetSaid.invalidate({ hostId });
	}, [hostId, name, utils]);

	const reply = useMemo(() => lastReply(said), [said]);
	const keeper = useMemo(() => new TabsByReply(id, store), [id, store]);
	useEffect(() => keeper.start(), [keeper]);
	useEffect(() => keeper.heard(reply), [keeper, reply]);

	const list = useMemo(() => privatePageTitles.all(id), [id]);
	const pages = useSyncExternalStore(list.subscribe, list.getSnapshot);
	return useMemo(() => waitingPage(reply, pages ?? []), [reply, pages]);
}
