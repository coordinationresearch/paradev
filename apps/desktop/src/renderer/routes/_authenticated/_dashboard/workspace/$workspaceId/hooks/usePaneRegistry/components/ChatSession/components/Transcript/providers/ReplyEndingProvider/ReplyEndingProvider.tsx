import { createContext, type ReactNode, useContext } from "react";

/** Fleet: a reply whose last line is drawn as a card. */
export interface ReplyEnding {
	itemId: string;
	/** The reply without that line. */
	text: string;
	/** It has the reply's footer in it. */
	card: ReactNode;
}

/** By the reply's item ID. */
export type ReplyEndings = ReadonlyMap<string, ReplyEnding>;

const ReplyEndingContext = createContext<ReplyEndings>(new Map());

export const ReplyEndingProvider = ReplyEndingContext.Provider;

export function useReplyEnding(itemId: string | null): ReplyEnding | null {
	const endings = useContext(ReplyEndingContext);
	return itemId === null ? null : (endings.get(itemId) ?? null);
}
