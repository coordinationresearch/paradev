import { type RefObject, useCallback, useEffect, useEffectEvent } from "react";
import { resolveHotkeyFromEvent } from "renderer/hotkeys";
import { focusSince } from "../../../../utils/focusSince";
import { paneArea } from "../../../../utils/paneArea";
import { passOn } from "../../../../utils/passedReturn";
import { swallow } from "../../../../utils/swallowHeld";

const PANE = "[data-pane-kind]";
const POPOVER =
	"[role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox']";

function takesText(element: Element): boolean {
	return element.closest("input, textarea, select, [contenteditable]") !== null;
}

/** Text, a paste, or Return. Space and the arrows still scroll the messages. */
function isForMessage(event: KeyboardEvent): boolean {
	const { key, metaKey, ctrlKey, altKey, shiftKey, isComposing } = event;
	if (isComposing || ctrlKey) return false;
	if (metaKey) return key === "v" && !altKey && !shiftKey;
	if (key === "Enter") return !altKey && !shiftKey;
	return key.length === 1 && key !== " ";
}

const isText = ({ key, metaKey }: KeyboardEvent) =>
	key.length === 1 && !metaKey;

/** Where the user last was in the whole window, and when. */
const last = {
	/** The pane the user used, or the field the user wrote in outside the panes. */
	place: null as Element | null,
	at: 0,
	/** What the user pressed the pointer on, until it takes the focus or the user presses a key. */
	pressed: null as Element | null,
	/** What has the focus from a click. */
	clicked: null as Element | null,
};
function onUse(event: Event) {
	if (event.type === "keydown") {
		last.pressed = null;
		return;
	}
	// A key counts when the user lets go: what it closed goes away without a blur.
	last.at = performance.now();
	if (!(event.target instanceof Element) || event.type === "keyup") return;
	const { target } = event;
	const pane = target.closest(PANE);
	if (pane) last.place = pane;
	if (event.type === "pointerdown") last.pressed = target;
	if (event.type !== "focus") return;
	// The user writes elsewhere now. A menu or a notice the user used leaves the user in the chat.
	if (!pane && takesText(target)) last.place = target;
	last.clicked = target.contains(last.pressed) ? target : null;
	last.pressed = null;
}
if (typeof window !== "undefined") {
	for (const type of ["pointerdown", "focus", "blur", "keydown", "keyup"]) {
		window.addEventListener?.(type, onUse, true);
	}
}

const isHidden = (element: Element) =>
	!element.isConnected ||
	element.closest("[inert], [aria-hidden='true']") !== null;

/** Whether a key is for the chat in `pane` when the user was last in `place`: in it, or nowhere that is left. One that isn't text is also for it from the right panel. */
function isKeyFrom(
	place: Element | null,
	pane: Element,
	isText: boolean,
): boolean {
	if (place === pane) return true;
	if (paneArea(pane) === "right") return false;
	if (!place || isHidden(place)) return true;
	return (
		!isText &&
		paneArea(place) === "right" &&
		place.matches(PANE) &&
		!place.matches("[data-pane-kind='terminal'], [data-pane-kind='chat']")
	);
}

/** Whether a key is for this chat: the keyboard is in it, or on nothing that has a use for the key. */
function isIdleIn(view: HTMLElement | null, isText = false): boolean {
	if (!view || isHidden(view)) return false;
	const pane = view.closest(PANE) ?? view;
	const active = document.activeElement;
	if (!active || active === document.body) {
		return isKeyFrom(last.place, pane, isText);
	}
	if (active === pane) return true;
	if (takesText(active)) return false;
	const isClicked = active === last.clicked;
	if (view.contains(active)) {
		return isClicked || active.matches("[data-chat-viewport]");
	}
	if (active.matches(PANE)) {
		return isKeyFrom(active, pane, isText);
	}
	return (
		isClicked &&
		!active.closest(`${PANE}, ${POPOVER}, button, a[href]`) &&
		isKeyFrom(last.place, pane, isText)
	);
}

const hasSelection = () => window.getSelection()?.isCollapsed === false;

/** Whether the box may take the keyboard before the user presses a key. Text the user selected to copy keeps it, and so do messages the user tabbed to, which scroll by key. */
function isUnused(view: HTMLElement | null): boolean {
	const active = document.activeElement;
	const isReading =
		active !== last.clicked && active?.matches("[data-chat-viewport]");
	return !hasSelection() && !isReading && isIdleIn(view, true);
}

/** Whether a chat that opens may take the keyboard: the user isn't in a pane, a field or a popover. In the right panel it waits to be asked. */
function isFree(view: HTMLElement | null): boolean {
	if (!view || isHidden(view) || paneArea(view) === "right") return false;
	const active = document.activeElement;
	// The box of a chat the user just left keeps the focus until the next frame is drawn.
	if (!active || active === document.body || isHidden(active)) return true;
	return !takesText(active) && !active.closest(`${PANE}, ${POPOVER}`);
}

/**
 * Keeps the keyboard in the chat's message box. A chat that opens takes it, as
 * a terminal does. Wispr Flow needs the keyboard in a field before the user speaks,
 * and its Fn key never reaches the page, so the box also takes it after a click
 * on a sidebar row, and when the agent starts to wait and nothing else has it.
 * After a click on an empty part of the right panel, Return and a paste move
 * the keyboard to the box. A click on a message puts it in the list of
 * them, where Return does nothing. The box takes it back after the click, or at
 * the next key when the user selected text to copy. A button in the chat keeps it,
 * unless the user only clicked it. Returns the view's click handler.
 */
export function useBoxKeys(
	viewRef: RefObject<HTMLElement | null>,
	{ isActive, isWaiting }: { isActive: boolean; isWaiting: boolean },
	focusBox: () => HTMLElement | null,
): (event: { target: EventTarget }) => void {
	const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
		if (!isForMessage(event) || resolveHotkeyFromEvent(event)) return;
		if (!isIdleIn(viewRef.current, isText(event))) return;
		const box = focusSince(last.at, focusBox);
		// The browser types text and pastes where the focus is by then. A Return is the box's own key.
		if (!box || event.key !== "Enter") return;
		swallow(event);
		if (!event.repeat) passOn(event, box);
	});
	useEffect(() => {
		if (!isActive) return;
		const listener = (event: KeyboardEvent) => onKeyDown(event);
		window.addEventListener("keydown", listener, true);
		return () => window.removeEventListener("keydown", listener, true);
	}, [isActive]);
	// By the next frame a click can have made another chat the active one.
	const onUnused = useEffectEvent(() => {
		if (isActive && isUnused(viewRef.current)) focusSince(last.at, focusBox);
	});
	useEffect(() => {
		if (!isActive || !isWaiting) return;
		const frame = requestAnimationFrame(() => onUnused());
		return () => cancelAnimationFrame(frame);
	}, [isActive, isWaiting]);
	useEffect(() => {
		if (!isActive) return;
		const onClick = ({ target, metaKey, shiftKey }: MouseEvent) => {
			// With ⌘ or ⇧ the user selects rows.
			if (metaKey || shiftKey) return;
			if (viewRef.current?.contains(target as Node)) return;
			requestAnimationFrame(() => onUnused());
		};
		window.addEventListener("click", onClick);
		return () => window.removeEventListener("click", onClick);
	}, [isActive, viewRef]);
	useEffect(() => {
		if (!isActive) return;
		const frame = requestAnimationFrame(() => {
			if (isFree(viewRef.current)) focusSince(last.at, focusBox);
		});
		return () => cancelAnimationFrame(frame);
	}, [isActive, viewRef, focusBox]);

	return useCallback(
		({ target }) => {
			if (!viewRef.current?.contains(target as Node)) return;
			// By then a menu that this click opened has the focus.
			requestAnimationFrame(() => {
				if (!hasSelection() && isIdleIn(viewRef.current)) focusBox();
			});
		},
		[viewRef, focusBox],
	);
}
