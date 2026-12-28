import { useNavigate } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";
import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { useCloudWorkspaces } from "renderer/hooks/useCloudWorkspaces";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { authClient } from "renderer/lib/auth-client";
import { rowPlaceOf } from "renderer/routes/_authenticated/_dashboard/fleet/utils/activeRowScroll";
import {
	pickAfterClose,
	pickCopyAfterClose,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/afterClose";
import { followShownOrder } from "renderer/routes/_authenticated/_dashboard/fleet/utils/orderSidebar";
import { useRowPlacesStore } from "renderer/routes/_authenticated/_dashboard/fleet/utils/rowPlaces";
import { useShownOrderStore } from "renderer/routes/_authenticated/_dashboard/fleet/utils/shownOrder";
import {
	EMPTY_CLOUD_SIDEBAR,
	useCloudSidebarStore,
} from "renderer/routes/_authenticated/_dashboard/stores/cloudSidebarStore";
import { useDeletingWorkspacesStore } from "renderer/routes/_authenticated/_dashboard/stores/deletingWorkspacesStore";
import { buildCloudSidebar } from "renderer/routes/_authenticated/_dashboard/utils/buildCloudSidebar";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { useTagFolderContext } from "renderer/routes/_authenticated/utils/workspaceTagFolders";
import { getFlattenedWorkspaceIds } from "../../utils/getFlattenedWorkspaceIds";
import {
	resolveWorkspaceRemovalNavigationTarget,
	type WorkspaceRemovalNavigationTarget,
} from "./navigationTarget";

function reportRemovalNavigationError(error: unknown) {
	console.error("[useNavigateAwayFromWorkspace] navigation failed", error);
}

/**
 * If the user is viewing the workspace about to be removed, navigate to a
 * valid next visible workspace sibling (or home). No-ops when the active
 * route is a different workspace, so callers can fire this up-front without
 * hijacking the user if they've already moved on.
 */
export function useNavigateAwayFromWorkspace() {
	const navigate = useNavigate();
	const matchRoute = useMatchRoute();
	const collections = useCollections();
	const { workspaces, isReady } = useHostWorkspaces();
	const tagFolderContext = useTagFolderContext();
	const workspaceIds = useMemo(
		() => new Set(workspaces.map((workspace) => workspace.id)),
		[workspaces],
	);
	const organizationId = useActiveOrganizationId();
	const { data: session } = authClient.useSession();
	const userId = session?.user?.id ?? null;
	const { workspaces: cloudWorkspaces } = useCloudWorkspaces();
	const cloudSidebarState = useCloudSidebarStore((state) =>
		organizationId
			? (state.byOrganization[organizationId] ?? EMPTY_CLOUD_SIDEBAR)
			: EMPTY_CLOUD_SIDEBAR,
	);
	const cloudWorkspaceIds = useMemo(() => {
		const layout = buildCloudSidebar({
			workspaces: cloudWorkspaces ?? [],
			state: cloudSidebarState,
			userId,
		});
		return [
			...layout.ungrouped,
			...layout.groups.flatMap((group) => group.workspaces),
		].map((workspace) => workspace.id);
	}, [cloudWorkspaces, cloudSidebarState, userId]);

	const navigateAwayFromWorkspace = useCallback(
		(
			workspaceId: string,
			additionalDeletingWorkspaceIds?: ReadonlySet<string>,
		) => {
			const workspaceMatch = matchRoute({
				to: "/workspace/$workspaceId",
				fuzzy: true,
			});
			const activeWorkspaceId =
				workspaceMatch !== false ? workspaceMatch.workspaceId : null;
			const cloudIds = new Set(cloudWorkspaceIds);
			// Before the host fan-out settles, an unlisted sibling means
			// "unknown", not "gone" — prefer navigating to it over home; the
			// workspace route's own not-found handling covers a true miss.
			const isWorkspaceValid = (id: string) =>
				cloudIds.has(id) || !isReady || workspaceIds.has(id);
			// Rows mid-destroy stay listed until the archive commit lands
			// (after teardown) — exclude every in-flight destroy, not just
			// the caller's own batch. Read at call time for freshness.
			const isWorkspaceDeleting = (id: string) =>
				additionalDeletingWorkspaceIds?.has(id) === true ||
				useDeletingWorkspacesStore.getState().deletingIds.has(id);
			const canOpen = (id: string) =>
				isWorkspaceValid(id) && !isWorkspaceDeleting(id);
			// Fleet: the row above it in the list the user closed it from, else below:
			// Priority, Recent, Queue or its project, never a row off screen.
			const { copies, enter, failed } = useRowPlacesStore.getState();
			const place =
				activeWorkspaceId === workspaceId ? rowPlaceOf(workspaceId) : null;
			const copyPick =
				place && place.section !== "lanes"
					? pickCopyAfterClose(
							copies[place.section].filter(
								(id) => id !== workspaceId || !place.isAnswered,
							),
							workspaceId,
							place.index,
							canOpen,
						)
					: null;
			const shownRows = useShownOrderStore.getState().rows;
			const fleetPick =
				copyPick ??
				(activeWorkspaceId === workspaceId && shownRows
					? pickAfterClose(shownRows, workspaceId, canOpen)
					: null);
			const foldedIds = new Set(
				shownRows?.filter((row) => row.folded).map((row) => row.id),
			);
			const target: WorkspaceRemovalNavigationTarget | null = fleetPick
				? { kind: "workspace", workspaceId: fleetPick }
				: resolveWorkspaceRemovalNavigationTarget({
						activeWorkspaceId,
						removedWorkspaceId: workspaceId,
						// The cloud section renders above the projects and sessions.
						orderedWorkspaceIds: [
							...cloudWorkspaceIds,
							// The fork's sidebar order, so the next row is the one beside it on screen.
							...followShownOrder(
								getFlattenedWorkspaceIds(
									collections,
									workspaces,
									tagFolderContext,
								).filter((id) => !cloudIds.has(id)),
								shownRows?.map((row) => row.id) ?? null,
							),
						].filter((id) => id === workspaceId || !foldedIds.has(id)),
						isWorkspaceValid,
						isWorkspaceDeleting,
					});

			if (!target) return null;
			if (target.kind === "workspace") {
				enter(copyPick && place ? place.section : "lanes", target.workspaceId);
				void navigateToWorkspace(target.workspaceId, navigate, {
					replace: true,
				}).catch((error) => {
					failed(target.workspaceId);
					reportRemovalNavigationError(error);
				});
				return target;
			}
			// Straight to the empty state — "/" detours through the v1
			// workspace index, which can restore stale pre-migration state
			// (SUPER-1814).
			void navigate({ to: "/new-workspace", replace: true }).catch(
				reportRemovalNavigationError,
			);
			return target;
		},
		[
			collections,
			cloudWorkspaceIds,
			workspaceIds,
			workspaces,
			tagFolderContext,
			matchRoute,
			navigate,
			isReady,
		],
	);

	return { navigateAwayFromWorkspace };
}
