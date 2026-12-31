import { createContext, type ReactNode, useContext, useMemo } from "react";
import type { LinkCard } from "../../../../../../utils/sessionLinks";

const LinkCardsContext = createContext<ReadonlyMap<string, LinkCard>>(
	new Map(),
);

/** What each card in the chat's history says, by its row's item ID. */
export function LinkCardsProvider({
	cards,
	children,
}: {
	cards: readonly LinkCard[];
	children: ReactNode;
}) {
	const byId = useMemo(
		() => new Map(cards.map((card) => [card.id, card])),
		[cards],
	);
	return <LinkCardsContext value={byId}>{children}</LinkCardsContext>;
}

export const useLinkCard = (id: string): LinkCard | undefined =>
	useContext(LinkCardsContext).get(id);
