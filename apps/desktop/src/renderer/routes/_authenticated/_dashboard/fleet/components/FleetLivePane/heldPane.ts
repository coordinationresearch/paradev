import { createContext, useContext } from "react";

const HeldPane = createContext(false);

export const HeldPaneProvider = HeldPane.Provider;

/** Whether this pane shows its saved copy and may not attach yet. */
export const useHeldPane = (): boolean => useContext(HeldPane);
