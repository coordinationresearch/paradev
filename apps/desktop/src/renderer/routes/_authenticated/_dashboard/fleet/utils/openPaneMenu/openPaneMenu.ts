import { create } from "zustand";

/** The pane whose own menu another control opened: its sessions, or a page's versions. */
export const useOpenPaneMenu = create<{ paneId: string | null }>(() => ({
	paneId: null,
}));

export const openPaneMenu = (paneId: string): void =>
	useOpenPaneMenu.setState({ paneId });

export const closePaneMenu = (): void =>
	useOpenPaneMenu.setState({ paneId: null });
