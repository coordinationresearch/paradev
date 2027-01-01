import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useSidebarWorkspaceStatuses } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/providers/DashboardSidebarWorkspaceStatusProvider";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import {
	type AheadSession,
	chatsAhead,
	sessionsAhead,
} from "../../utils/chatsAhead";
import { terminalView } from "../../utils/terminalView";

/** Has the sessions' chats ready before the user opens one. Draws nothing. */
export function FleetChatsAhead() {
	const statuses = useSidebarWorkspaceStatuses();
	const { findWorkspace, cache } = useHostWorkspaces();
	const isChosen = useSyncExternalStore(
		terminalView.subscribe,
		terminalView.isChosen,
	);
	const wanted = useMemo(() => {
		if (!isChosen) return "[]";
		return JSON.stringify(
			sessionsAhead(statuses, (workspaceId) => {
				const hostId = findWorkspace(workspaceId)?.hostId;
				if (!hostId || cache.isSandboxHost(hostId)) return null;
				return cache.resolveHostUrl(hostId);
			}),
		);
	}, [isChosen, statuses, findWorkspace, cache]);
	useEffect(() => {
		chatsAhead.want(JSON.parse(wanted) as AheadSession[]);
	}, [wanted]);
	useEffect(() => () => chatsAhead.stop(), []);
	return null;
}
