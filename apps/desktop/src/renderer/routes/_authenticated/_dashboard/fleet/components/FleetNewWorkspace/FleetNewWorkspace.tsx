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

	return (
		<Dialog
			open={intent !== null}
			onOpenChange={(open) => {
				if (!open) dismiss();
			}}
		>
			<DialogPortal>
				{/* Takes the click that closes the overlay, so it doesn't also land in a terminal. */}
				<div className="fade-in-0 fixed inset-0 z-50 animate-in bg-black/30 duration-200" />
			</DialogPortal>
			<DialogContent
				data-fleet-new-workspace
				showCloseButton={false}
				className="max-w-[640px] gap-0 rounded-xl p-0 shadow-2xl data-[state=closed]:animate-none! sm:max-w-[640px]"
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
