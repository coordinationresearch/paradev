import { createContext, useContext } from "react";
import type { PriorityRow } from "../priorityRows";

const PriorityRowContext = createContext<PriorityRow | null>(null);

export const PriorityRowProvider = PriorityRowContext.Provider;

/** The session whose Priority row this is in, or null in every other row. */
export const usePriorityRow = () => useContext(PriorityRowContext);
