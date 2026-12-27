import { createContext, useContext } from "react";
import { create } from "zustand";
import { launchRules } from "../launchRules";

interface NewWorkspaceIntent {
	projectId: string | null;
	session: boolean;
	hostId: string | null;
}

interface NewWorkspaceOverlayState {
	/** Whether a dashboard screen is up to draw over. Settings, onboarding and the page itself are not. */
	available: boolean;
	/** What the opener asked for; null while the overlay is closed. */
	intent: NewWorkspaceIntent | null;
	/** The grid tile the new session goes in, when the user asked for one there. */
	tile: number | null;
	/** Counts openings, so a send can tell that its own overlay is gone. */
	opening: number;
	/** Where the user was typing, so closing puts the user back there. */
	returnFocus: HTMLElement | null;
	/** A send is uploading or looking things up. It resets the shared draft when it lands. */
	sending: boolean;
	/** The last press in the overlay was ⌘Return or a ⌘-click, so the send it starts opens the new workspace. */
	opensNew: boolean;
	setAvailable: (available: boolean) => void;
	setSending: (sending: boolean) => void;
	/** Every key and click in the overlay. One during a send doesn't change it. */
	notePress: (opensNew: boolean) => void;
	clearHost: () => void;
	close: () => void;
	/** Escape or a click outside. Waits for a send, so reopening can't lose a new draft or send twice. */
	dismiss: () => void;
}

export const useNewWorkspaceOverlayStore = create<NewWorkspaceOverlayState>(
	(set) => ({
		available: false,
		intent: null,
		tile: null,
		opening: 0,
		returnFocus: null,
		sending: false,
		opensNew: false,
		setAvailable: (available) =>
			set(available ? { available } : { available, intent: null }),
		setSending: (sending) => set({ sending }),
		notePress: (opensNew) =>
			set((state) => (state.sending ? state : { opensNew })),
		clearHost: () =>
			set(({ intent }) => ({
				intent: intent && { ...intent, hostId: null },
			})),
		close: () => set({ intent: null }),
		dismiss: () =>
			set((state) =>
				state.sending ? state : { intent: null, opensNew: false },
			),
	}),
);

/** Opens the overlay. False when there is nothing to draw it over, so the caller opens the page. */
export function openFleetNewWorkspace(
	intent: Partial<NewWorkspaceIntent>,
	tile: number | null = null,
): boolean {
	const state = useNewWorkspaceOverlayStore.getState();
	if (!state.available) return false;
	launchRules.open(intent.hostId ?? null);
	const focused =
		typeof document !== "undefined" &&
		document.activeElement instanceof HTMLElement
			? document.activeElement
			: null;
	useNewWorkspaceOverlayStore.setState({
		intent: { projectId: null, session: false, hostId: null, ...intent },
		tile: state.intent ? state.tile : tile,
		opening: state.intent ? state.opening : state.opening + 1,
		returnFocus: state.intent ? state.returnFocus : focused,
		opensNew: state.intent ? state.opensNew : false,
	});
	return true;
}

/** Puts the user back where the user was typing, unless something else has the keyboard. */
export function restoreOverlayFocus(): void {
	const focused = document.activeElement;
	if (focused && focused !== document.body) return;
	const { returnFocus } = useNewWorkspaceOverlayStore.getState();
	if (returnFocus?.isConnected) returnFocus.focus();
}

/** True inside the overlay, false on the New Workspace page. */
export const FleetOverlayContext = createContext(false);
export const useFleetOverlay = () => useContext(FleetOverlayContext);
