import { createContext, useContext } from "react";

export interface WorkingSince {
	/** Epoch ms when the user last wrote to the session, or when it was made. */
	at: number;
	now: number;
}

const WorkingSinceContext = createContext<WorkingSince | null>(null);

export const WorkingSinceProvider = WorkingSinceContext.Provider;

/** Since when a Recent row's session has been working, or null in every other row. */
export const useWorkingSince = () => useContext(WorkingSinceContext);
