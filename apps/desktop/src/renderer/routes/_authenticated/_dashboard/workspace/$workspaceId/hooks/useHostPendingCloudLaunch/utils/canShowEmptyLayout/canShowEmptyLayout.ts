import type { WorkspaceHostTarget } from "renderer/hooks/host-service/useWorkspaceHostUrl";

/**
 * Whether the workspace is known to have nothing to show. Only a sandbox
 * can report a terminal launch whose waiting pane is about to open, so its
 * first answer is part of knowing the layout, and so is knowing the host kind.
 * Fleet: any other host first has to list its sessions, since a workspace this
 * Mac never opened has no saved tabs however many sessions it runs.
 */
export function canShowEmptyLayout({
	isLayoutReady,
	hostTarget,
	pendingLaunchStatus,
	sessionsListed,
}: {
	isLayoutReady: boolean;
	hostTarget: WorkspaceHostTarget;
	pendingLaunchStatus: "pending" | "success" | "error";
	sessionsListed: boolean;
}): boolean {
	if (!isLayoutReady) return false;
	switch (hostTarget.status) {
		case "loading":
			return false;
		case "not-found":
			return true;
		case "local-starting":
			return sessionsListed;
		case "ready":
			return hostTarget.kind === "sandbox"
				? pendingLaunchStatus !== "pending"
				: sessionsListed;
		default:
			return hostTarget satisfies never;
	}
}
