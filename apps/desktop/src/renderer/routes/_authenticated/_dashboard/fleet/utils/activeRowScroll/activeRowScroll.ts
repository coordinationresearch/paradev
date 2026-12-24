/** Marks a row's copy in the Priority section, with its workspace id. */
export const PRIORITY_ROW_ATTRIBUTE = "data-fleet-priority-row";
/** The same for a copy in the Recent section. */
export const RECENT_ROW_ATTRIBUTE = "data-fleet-recent-row";

function scrollerOf(element: Element): Element | null {
	for (let node = element.parentElement; node; node = node.parentElement) {
		const { overflowY } = getComputedStyle(node);
		if (overflowY === "auto" || overflowY === "scroll") return node;
	}
	return null;
}

function isInView(element: Element): boolean {
	const view = scrollerOf(element)?.getBoundingClientRect();
	if (!view) return false;
	const { top, bottom } = element.getBoundingClientRect();
	return bottom > view.top && top < view.bottom;
}

/**
 * Whether the row of the session just opened leaves the sidebar where it is. A
 * marked or recent session has two rows. Its copy scrolls only when its own
 * row is folded away, and its own row only when that copy is out of view, so a
 * click up there doesn't carry the user down the list.
 */
export function skipsActiveRowScroll(
	row: Element | null,
	workspaceId: string,
): boolean {
	if (!row) return true;
	const isCopy = (element: Element) =>
		element.closest(
			`[${PRIORITY_ROW_ATTRIBUTE}], [${RECENT_ROW_ATTRIBUTE}]`,
		) !== null;
	const others = [
		...document.querySelectorAll(
			`[data-fleet-row="${CSS.escape(workspaceId)}"]`,
		),
	].filter((other) => isCopy(other) !== isCopy(row));
	// A folded folder keeps its rows in the page, inert; a folded project drops them.
	const isFolded = (element: Element) => element.closest("[inert]") !== null;
	if (isCopy(row)) return others.some((other) => !isFolded(other));
	return others.some((copy) => isFolded(row) || isInView(copy));
}
