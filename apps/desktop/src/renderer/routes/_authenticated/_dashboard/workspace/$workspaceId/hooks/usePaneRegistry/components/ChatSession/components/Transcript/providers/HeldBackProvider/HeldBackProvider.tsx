import { createContext, type ReactNode, useContext } from "react";

/** A message that isn't on its way yet, though the file lacks it. */
export interface HeldBack {
	id: string;
	/** What the user can do with it, left of its bubble. */
	actions: ReactNode;
}

const HeldBackContext = createContext<HeldBack | null>(null);

export const HeldBackProvider = HeldBackContext.Provider;

export function useHeldBack(id: string): HeldBack | null {
	const heldBack = useContext(HeldBackContext);
	return heldBack?.id === id ? heldBack : null;
}

export const useHeldBackId = () => useContext(HeldBackContext)?.id ?? null;
