import { createContext, useContext } from "react";
import type { RowSpot, SidebarRows } from "../leavingRows";

/** What is true now of the rows that are kept in their old places. */
export interface LeavingNow {
	spots: ReadonlyMap<string, RowSpot>;
	/** The whole sidebar with every row in its new place. */
	settled: SidebarRows;
}

const LeavingNowContext = createContext<LeavingNow | null>(null);
const LeavingIdsContext = createContext<ReadonlySet<string>>(new Set());

export const LeavingNowProvider = LeavingNowContext.Provider;
/** Says which rows inside are about to go to another place in their own list. */
export const LeavingIdsProvider = LeavingIdsContext.Provider;

/** Null while every row is in its place. */
export const useLeavingNow = () => useContext(LeavingNowContext);
export const useIsLeaving = (id: string) =>
	useContext(LeavingIdsContext).has(id);
