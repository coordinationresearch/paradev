import { toast } from "@superset/ui/sonner";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCloudSidebarStore } from "renderer/routes/_authenticated/_dashboard/stores/cloudSidebarStore";
import { useDashboardSidebarState } from "renderer/routes/_authenticated/hooks/useDashboardSidebarState";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { createToast } from "../../utils/createToast";
import { startInTile } from "../../utils/gridPicks";
import { launchRules } from "../../utils/launchRules";
import {
	restoreOverlayFocus,
	useFleetOverlay,
	useNewWorkspaceOverlayStore,
} from "../../utils/newWorkspaceOverlay";

/**
 * What a create from the overlay does instead of opening the new workspace:
 * put it in the sidebar, which its page otherwise does, and say how it went.
 * ⌘Return, or ⌘ held on the send button, opens it as well.
 * Null on the New Workspace page, which follows the create as upstream does.
 */
export function useFleetStayPut(isSubmitting: boolean) {
	const inOverlay = useFleetOverlay();
	const navigate = useNavigate();
	const { machineId } = useLocalHostService();
	const { ensureWorkspaceInSidebar } = useDashboardSidebarState();
	const setCloudInSidebar = useCloudSidebarStore((state) => state.setInSidebar);

	const [opening] = useState(
		() => useNewWorkspaceOverlayStore.getState().opening,
	);
	const setSending = useNewWorkspaceOverlayStore((state) => state.setSending);
	useEffect(() => {
		if (!inOverlay) return;
		setSending(isSubmitting);
		return () => setSending(false);
	}, [inOverlay, isSubmitting, setSending]);

	// Capture, so it's noted before the composer sends. Every key and click, since Space on the
	// send button sends too, and an earlier ⌘-click elsewhere mustn't count. Of the keys only
	// ⌘Return opens, so ⌘V or ⌘1 before the overlay closes doesn't look like it.
	useEffect(() => {
		if (!inOverlay) return;
		const { notePress } = useNewWorkspaceOverlayStore.getState();
		const onKeyDown = (event: KeyboardEvent) => {
			if (!event.repeat) notePress(event.metaKey && event.key === "Enter");
		};
		const onClick = (event: MouseEvent) => notePress(event.metaKey);
		window.addEventListener("keydown", onKeyDown, true);
		window.addEventListener("click", onClick, true);
		return () => {
			window.removeEventListener("keydown", onKeyDown, true);
			window.removeEventListener("click", onClick, true);
		};
	}, [inOverlay]);
	const openedCloud = useRef<{
		workspaceId: string;
		opened: Promise<boolean>;
	} | null>(null);

	/** False when it didn't open, so the user still hears how the create went. */
	const open = useCallback(
		async (workspaceId: string) => {
			try {
				await navigate({
					to: "/workspace/$workspaceId",
					params: { workspaceId },
				});
				return true;
			} catch (error) {
				console.error("[useFleetStayPut] failed to open workspace", error);
				return false;
			}
		},
		[navigate],
	);

	/** ⌘Return's open. The overlay left the keyboard for the new workspace, so a failure gives it back. */
	const openNew = useCallback(
		async (workspaceId: string) => {
			const opened = await open(workspaceId);
			if (!opened) restoreOverlayFocus();
			return opened;
		},
		[open],
	);

	return useMemo(() => {
		if (!inOverlay) return null;
		return {
			/**
			 * True when the user went to another screen while the send was still uploading.
			 * The draft may be on screen again there, so the send stops and says so.
			 */
			abandoned: () => {
				const state = useNewWorkspaceOverlayStore.getState();
				if (state.intent && state.opening === opening) return false;
				toast.error("Workspace not started", {
					description:
						"You left before it was sent. Your prompt is still in New Workspace.",
				});
				return true;
			},
			started: (
				projectId: string | null,
				{
					hostId,
					...create
				}: Omit<Parameters<typeof createToast>[0], "open"> & {
					hostId: string;
				},
			) => {
				const notePlaced = launchRules.placedNote(hostId, machineId);
				notePlaced?.(create.workspaceId);
				ensureWorkspaceInSidebar(create.workspaceId, projectId);
				void create.completed.then((outcome) => {
					if (!outcome.ok || outcome.workspaceId === create.workspaceId) return;
					notePlaced?.(outcome.workspaceId);
					ensureWorkspaceInSidebar(outcome.workspaceId, projectId);
				});
				const { opensNew, tile } = useNewWorkspaceOverlayStore.getState();
				if (!opensNew && tile !== null) {
					void startInTile(tile, create.workspaceId, create.completed);
					// The tile shows the rest.
					void create.completed.then((outcome) => {
						if (!outcome.ok) void createToast({ ...create, open });
					});
					return;
				}
				if (!opensNew) {
					void createToast({ ...create, open });
					return;
				}
				void openNew(create.workspaceId).then(async (opened) => {
					if (opened) {
						// Its page says how it goes, unless the user has left it when it fails.
						const outcome = await create.completed;
						if (outcome.ok || create.isViewing()) return;
					}
					void createToast({ ...create, open });
				});
			},
			cloudStarted: (organizationId: string, workspaceId: string) => {
				setCloudInSidebar(organizationId, workspaceId, true);
				if (useNewWorkspaceOverlayStore.getState().opensNew) {
					openedCloud.current = { workspaceId, opened: openNew(workspaceId) };
					return;
				}
				toast.loading("Starting cloud workspace…", {
					id: `fleet-create-${workspaceId}`,
					action: { label: "Open", onClick: () => open(workspaceId) },
				});
			},
			cloudReady: async (workspaceId: string) => {
				const own = openedCloud.current;
				if (own?.workspaceId === workspaceId && (await own.opened)) return;
				toast.success("Cloud workspace started", {
					id: `fleet-create-${workspaceId}`,
					action: { label: "Open", onClick: () => open(workspaceId) },
					duration: 4000,
				});
			},
			cloudFailed: (organizationId: string, workspaceId: string) => {
				setCloudInSidebar(organizationId, workspaceId, false);
				toast.dismiss(`fleet-create-${workspaceId}`);
			},
		};
	}, [
		inOverlay,
		opening,
		machineId,
		ensureWorkspaceInSidebar,
		setCloudInSidebar,
		open,
		openNew,
	]);
}
