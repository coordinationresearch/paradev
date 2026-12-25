import {
	type CopySection,
	type RowSection,
	useRowPlacesStore,
} from "../rowPlaces";

/** Marks a row's copy in the Priority section, with its workspace id. */
export const PRIORITY_ROW_ATTRIBUTE = "data-fleet-priority-row";
/** The same for a copy in the Recent section. */
export const RECENT_ROW_ATTRIBUTE = "data-fleet-recent-row";
/** The same for a copy in the Queue section. */
export const QUEUE_ROW_ATTRIBUTE = "data-fleet-queue-row";

const ATTRIBUTE: Record<CopySection, string> = {
	priority: PRIORITY_ROW_ATTRIBUTE,
	recent: RECENT_ROW_ATTRIBUTE,
	queue: QUEUE_ROW_ATTRIBUTE,
};
const COPIES = Object.values(ATTRIBUTE)
	.map((attribute) => `[${attribute}]`)
	.join();

function sectionOf(row: Element): RowSection {
	const copy = row.closest(COPIES);
	const sections = Object.keys(ATTRIBUTE) as CopySection[];
	return (
		sections.find((section) => copy?.hasAttribute(ATTRIBUTE[section])) ??
		"lanes"
	);
}

const rowsOf = (workspaceId: string) => [
	...document.querySelectorAll(`[data-fleet-row="${CSS.escape(workspaceId)}"]`),
];

// A folded folder keeps its rows in the page, inert; a folded project drops them.
const isFolded = (element: Element) => element.closest("[inert]") !== null;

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

/** The section of a session's first row in view; null when none is. */
export function sectionInView(workspaceId: string): RowSection | null {
	const row = rowsOf(workspaceId).find(
		(row) => !isFolded(row) && isInView(row),
	);
	return row ? sectionOf(row) : null;
}

/** For a click anywhere in the sidebar: ⌘↑ and ⌘↓ go on from the row it was on. One with a modifier only selects, and a row's own buttons do something else. */
export function enterClickedRow({
	target,
	metaKey,
	ctrlKey,
	shiftKey,
}: Pick<MouseEvent, "target" | "metaKey" | "ctrlKey" | "shiftKey">): void {
	if (metaKey || ctrlKey || shiftKey || !(target instanceof Element)) return;
	if (target.closest("button, input, textarea")) return;
	const row = target.closest<HTMLElement>("[data-fleet-row]");
	const id = row?.dataset.fleetRow;
	if (row && id) useRowPlacesStore.getState().enter(sectionOf(row), id);
}

/**
 * Whether the row of the session just opened leaves the sidebar where it is.
 * When the user clicked or stepped to one of its rows, only that row scrolls. Else, a
 * session in Priority, Recent or Queue has a copy there besides its own row, and
 * can be in both Recent and Queue. A copy scrolls only when its own row is folded
 * away, and then only the first one, and its own row only when no copy is in
 * view, so a click up there doesn't carry the user down the list.
 */
export function skipsActiveRowScroll(
	row: Element | null,
	workspaceId: string,
): boolean {
	if (!row) return true;
	const isCopy = (element: Element) => element.closest(COPIES) !== null;
	const rows = rowsOf(workspaceId);
	const place = useRowPlacesStore
		.getState()
		.places.find(({ id }) => id === workspaceId);
	const entered = rows.find(
		(other) => !isFolded(other) && sectionOf(other) === place?.section,
	);
	if (entered) return entered !== row;
	const others = rows.filter((other) => isCopy(other) !== isCopy(row));
	if (isCopy(row)) {
		if (others.some((other) => !isFolded(other))) return true;
		const copies = rows.filter((copy) => isCopy(copy) && !isFolded(copy));
		return copies.length > 0 && copies[0] !== row;
	}
	return others.some((copy) => isFolded(row) || isInView(copy));
}
