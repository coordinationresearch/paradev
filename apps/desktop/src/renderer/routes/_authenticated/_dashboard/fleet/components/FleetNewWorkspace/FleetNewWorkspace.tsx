import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogPortal,
	DialogTitle,
} from "@superset/ui/dialog";
import { useEffect } from "react";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { NewWorkspaceScreen } from "renderer/routes/_authenticated/components/DashboardNewWorkspaceModal/components/NewWorkspaceScreen";
import { DashboardNewWorkspaceDraftProvider } from "renderer/routes/_authenticated/components/DashboardNewWorkspaceModal/DashboardNewWorkspaceDraftContext";
import { fadeOutCopy } from "../../utils/fadeOutCopy";
import { backToGrid, focusPlaced } from "../../utils/gridSwap";
import {
	FleetOverlayContext,
	restoreOverlayFocus,
	useNewWorkspaceOverlayStore,
} from "../../utils/newWorkspaceOverlay";

const LAYERS =
	"[role=dialog], [role=alertdialog], [data-radix-popper-content-wrapper]";

const isSuggesting = () =>
	document.querySelector('[data-fleet-new-workspace] [role="listbox"]') !==
	null;

/** New Workspace over whatever is open. Closing or sending leaves the user where the user was. */
export function FleetNewWorkspace() {
	const matchRoute = useMatchRoute();
	const isPageOpen = !!matchRoute({ to: "/new-workspace" });
	const intent = useNewWorkspaceOverlayStore((state) => state.intent);
	const setAvailable = useNewWorkspaceOverlayStore(
		(state) => state.setAvailable,
	);
	const close = useNewWorkspaceOverlayStore((state) => state.close);
	const dismiss = useNewWorkspaceOverlayStore((state) => state.dismiss);

	// The page and the overlay share one draft and both listen for ⌘Return.
	useEffect(() => {
		setAvailable(!isPageOpen);
		return () => setAvailable(false);
	}, [isPageOpen, setAvailable]);

	// What closes it also resets the draft and moves the keyboard, so a copy
	// does the fading and nothing waits for it.
	useEffect(
		() =>
			useNewWorkspaceOverlayStore.subscribe((state, before) => {
				if (state.intent || !before.intent) return;
				fadeOutCopy(
					document.querySelectorAll<HTMLElement>(
						"[data-fleet-new-workspace-ground], [data-fleet-new-workspace]",
					),
				);
			}),
		[],
	);

	return (
		<Dialog
			open={intent !== null}
			onOpenChange={(open) => {
				if (!open) dismiss();
			}}
		>
			<DialogPortal>
				{/* Takes the click that closes the overlay, so it doesn't also land in a terminal. */}
				<div
					data-fleet-new-workspace-ground
					className="fade-in-0 fixed inset-0 z-50 animate-in bg-black/30 duration-200"
				/>
			</DialogPortal>
			<DialogContent
				data-fleet-new-workspace
				showCloseButton={false}
				// Glass, with the prompt box see-through too, and corners that follow that box.
				// The dimmed app behind is nearly black in dark mode, so it's brightened there,
				// under a tint deep enough to read over a white page. The round buttons
				// are a tint too, so they stay lighter than the prompt box.
				// The @ menu can't blur what's outside this box, so it's solid.
				className="max-w-[640px] gap-0 rounded-[28px] border-border/80 bg-popover/60 p-0 shadow-2xl backdrop-blur-xl backdrop-saturate-150 [--card:color-mix(in_oklab,var(--popover)_70%,transparent)] data-[state=closed]:animate-none! sm:max-w-[640px] dark:bg-popover/80 dark:backdrop-brightness-400 dark:[--card:color-mix(in_oklab,var(--background)_70%,transparent)] dark:[--secondary:color-mix(in_oklab,var(--foreground)_10%,transparent)] [&_.bg-popover\/95]:bg-popover"
				// The composer focuses itself.
				onOpenAutoFocus={(event) => event.preventDefault()}
				// A terminal behind can take focus on its own, such as when it connects.
				// That must not close this or take the user's keys. Menus and dialogs may.
				onFocusOutside={(event) => {
					event.preventDefault();
					const target = event.target as Element | null;
					if (target?.closest?.(LAYERS)) return;
					document
						.querySelector<HTMLElement>(
							'[data-fleet-new-workspace] [contenteditable="true"]',
						)
						?.focus();
				}}
				// Escape closes an open @ or / menu first. Radix hears the key before the menu does.
				onEscapeKeyDown={(event) => {
					if (isSuggesting()) event.preventDefault();
				}}
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					// The new workspace is opening and takes the keyboard.
					const { opensNew, isForGrid } =
						useNewWorkspaceOverlayStore.getState();
					if (opensNew) return;
					if (!isForGrid) {
						restoreOverlayFocus();
						return;
					}
					// It opened from the palette, which is gone.
					backToGrid();
					focusPlaced();
				}}
			>
				<DialogHeader className="sr-only">
					<DialogTitle>New workspace</DialogTitle>
					<DialogDescription>
						Write a prompt and pick where it runs.
					</DialogDescription>
				</DialogHeader>
				{intent && (
					<FleetOverlayContext.Provider value={true}>
						<DashboardNewWorkspaceDraftProvider onClose={close}>
							<NewWorkspaceScreen
								isOpen
								preSelectedProjectId={intent.projectId}
								preSelectedSession={intent.session}
								preSelectedHostId={intent.hostId}
							/>
						</DashboardNewWorkspaceDraftProvider>
					</FleetOverlayContext.Provider>
				)}
			</DialogContent>
		</Dialog>
	);
}
