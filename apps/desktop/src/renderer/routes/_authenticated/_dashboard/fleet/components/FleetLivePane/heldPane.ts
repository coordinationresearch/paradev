import { createContext, useContext } from "react";

/**
 * A pane that shows its saved copy and may not attach yet. "brief" while its
 * Mac is connected and should answer in a moment.
 */
export type PaneHeld = "brief" | "long" | null;

const HeldPane = createContext<PaneHeld>(null);

export const HeldPaneProvider = HeldPane.Provider;

export const useHeldPane = (): boolean => useContext(HeldPane) !== null;

export const useHeldFor = (): PaneHeld => useContext(HeldPane);
