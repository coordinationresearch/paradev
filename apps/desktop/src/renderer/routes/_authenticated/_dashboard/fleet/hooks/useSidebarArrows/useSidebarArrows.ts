import type { WorkspaceStore } from "@superset/panes";
import { type KeyboardEvent, useCallback } from "react";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { StoreApi } from "zustand/vanilla";
import { focusNext, plainArrow, textEdge } from "../../utils/arrowKeys";
import { scrollPage } from "./utils/scrollPage";

type Store = StoreApi<WorkspaceStore<PaneViewerData>>;

const PANE = "[data-pane-kind]";
/** What uses ← itself. */
const USES_ARROWS =
	"input, textarea, select, video, audio, [contenteditable], [role='tree'], [role='slider'], [role='tab'], [role='grid']";
/** On a list of buttons that the arrows walk. */
export const ARROW_STEPS = "data-arrow-steps";

const stepsIn = (area: Element | null | undefined) =>
	[...(area?.querySelectorAll(`[${ARROW_STEPS}]`) ?? [])].find((steps) =>
		steps.checkVisibility({ visibilityProperty: true }),
	);

/** Whether ← still scrolls something here, such as a wide code block. */
function scrollsLeft(target: Element): boolean {
	for (let up: Element | null = target; up; up = up.parentElement) {
		if (up.scrollLeft > 0) return true;
	}
	return false;
}

function focusActivePane(store: Store): boolean {
	const state = store.getState();
	const paneId = state.getActiveTab()?.activePaneId;
	if (!paneId) return false;
	const pane = document.querySelector(`[data-pane-id="${CSS.escape(paneId)}"]`);
	const steps = stepsIn(pane);
	if (!steps || !focusNext(steps, "right")) state.focusPane(paneId);
	return true;
}

/** The right sidebar's own keys: the arrows walk its buttons and scroll its page, and ← with nothing more to the left leaves it. */
export function sidebarKeys(
	event: KeyboardEvent<HTMLElement>,
	leave: () => boolean,
): void {
	const { target, currentTarget } = event;
	if (event.defaultPrevented || !(target instanceof Element)) return;
	// A menu it opened is drawn elsewhere.
	if (!currentTarget.contains(target)) return;
	const pane = target.closest(PANE);
	if (pane === target && scrollPage(pane, event)) {
		event.preventDefault();
		return;
	}
	const arrow = plainArrow(event);
	if (!arrow || target.shadowRoot || target.closest(USES_ARROWS)) return;
	const steps = stepsIn(pane);
	if (steps && focusNext(steps, arrow)) {
		event.preventDefault();
		return;
	}
	if (arrow !== "left" || event.repeat || scrollsLeft(target)) return;
	if (leave()) event.preventDefault();
}

/** Takes the keyboard to the open right sidebar and back. */
export function useSidebarArrows({
	centerStore,
	rightStore,
	enabled,
	isOpen,
	isExpanded,
}: {
	centerStore: Store;
	rightStore: Store;
	enabled: boolean;
	isOpen: boolean;
	/** The right sidebar covers the main area, so there is nowhere to go. */
	isExpanded: boolean;
}): {
	onCenterKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
	/** Whether it left. */
	leave: () => boolean;
} {
	const canCross = enabled && isOpen && !isExpanded;
	const leave = useCallback(
		() => canCross && focusActivePane(centerStore),
		[canCross, centerStore],
	);
	/** → after the last character of a message goes to the sidebar. */
	const onCenterKeyDown = (event: KeyboardEvent<HTMLElement>) => {
		if (textEdge(event) !== "right") return;
		if (!(event.target as Element).closest("[data-chat-box]")) return;
		if (canCross && focusActivePane(rightStore)) event.preventDefault();
	};
	return { onCenterKeyDown, leave };
}
