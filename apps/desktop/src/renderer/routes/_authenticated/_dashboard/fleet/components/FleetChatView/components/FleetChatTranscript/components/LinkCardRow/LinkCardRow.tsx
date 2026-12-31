import { useLinkCard } from "../../providers/LinkCardsProvider";
import { LinkCard } from "../LinkCard";

/** The row of a chat's history where another session came up. */
export function LinkCardRow({ id }: { id: string }) {
	const card = useLinkCard(id);
	return card ? <LinkCard card={card} /> : null;
}
