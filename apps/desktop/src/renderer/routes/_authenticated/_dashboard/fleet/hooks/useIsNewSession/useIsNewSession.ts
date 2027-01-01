import { useCallback, useSyncExternalStore } from "react";
import type { DashboardSidebarWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { hasEarlierPlace } from "../../utils/movedSessions";

/** How long a session has its green dot. */
export const NEW_FOR_MS = 60_000;

/** A timer can fire just before its time. */
const TIMER_SLACK_MS = 50;

/**
 * Whether a session was made in the last minute. One that moved here from
 * another Mac is a new workspace, but not a new session.
 */
export function useIsNewSession(
	workspace: Pick<
		DashboardSidebarWorkspace,
		"id" | "hostId" | "projectId" | "branch" | "type" | "createdAt"
	>,
): boolean {
	const createdAt = new Date(workspace.createdAt).getTime();
	const timeLeft = useCallback(() => {
		const left = createdAt + NEW_FOR_MS - Date.now();
		// Another Mac's clock can be a little ahead of this one, never a minute.
		return left > 0 && left <= 2 * NEW_FOR_MS ? left : 0;
	}, [createdAt]);
	const subscribe = useCallback(
		(onChange: () => void) => {
			let timer: ReturnType<typeof setTimeout> | undefined;
			// Set again when the clock was put back meanwhile.
			const wait = () => {
				const left = timeLeft();
				if (left > 0) timer = setTimeout(wait, left + TIMER_SLACK_MS);
				else onChange();
			};
			if (timeLeft() > 0) wait();
			return () => clearTimeout(timer);
		},
		[timeLeft],
	);
	const isRecent = useSyncExternalStore(subscribe, () => timeLeft() > 0);
	return useHostWorkspacesSelector(
		({ workspaces, archivedWorkspaces }) =>
			isRecent &&
			!hasEarlierPlace(workspace, [...workspaces, ...archivedWorkspaces]),
	);
}
