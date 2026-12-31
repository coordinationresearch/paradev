/** A Draft may stick out by a hair. */
const SLACK = 1;

const find = (slot: Element | null, n: number) =>
	slot?.querySelector(`[data-fleet-draft="${n}"]`) ?? null;

/**
 * Whether the user can read this Draft to its end, between the chat's top edge and
 * what is over the chat at its bottom. One taller than that counts by its end.
 */
export function isDraftInView(
	slot: Element | null,
	n: number,
	over: readonly (Element | null | undefined)[],
): boolean {
	const draft = find(slot, n)?.getBoundingClientRect();
	const chat = slot?.closest("[data-chat-viewport]")?.getBoundingClientRect();
	if (!draft) return false;
	if (!chat) return true;
	const tops = over
		.map((element) => element?.getBoundingClientRect())
		.filter((box) => box !== undefined && box.height > 0)
		.map((box) => box?.top ?? chat.bottom);
	const bottom = Math.min(chat.bottom, ...tops);
	const isTall = draft.height > bottom - chat.top;
	return (
		draft.bottom <= bottom + SLACK &&
		(isTall ? draft.bottom > chat.top : draft.top >= chat.top - SLACK)
	);
}

/** Scrolls the chat to its end, where the Drafts are, or up to one that is over the top. */
export function showDraft(slot: Element | null, n: number): void {
	const chat = slot?.closest("[data-chat-viewport]");
	const draft = find(slot, n);
	if (!chat || !draft) return;
	chat.scrollTop = chat.scrollHeight;
	const over = chat.getBoundingClientRect().top;
	const { top } = draft.getBoundingClientRect();
	if (top < over) chat.scrollTop -= over - top;
}
