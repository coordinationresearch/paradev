import { type RefObject, useCallback, useEffect, useEffectEvent } from "react";
import { resolveHotkeyFromEvent } from "renderer/hotkeys";
import { focusSince } from "../../../../utils/focusSince";
import { swallow } from "../../../../utils/swallowHeld";

const PANE = "[data-pane-kind]";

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

/** Where the user last was in the whole window, and when. */
const last = {
	pane: null as Element | null,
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
	if (pane) last.pane = pane;
	if (event.type === "pointerdown") last.pressed = target;
	if (event.type !== "focus") return;
	// The user writes elsewhere now. A menu or a notice the user used leaves the user in the chat.
	if (!pane && takesText(target)) last.pane = null;
	last.clicked = target.contains(last.pressed) ? target : null;
	last.pressed = null;
}
if (typeof window !== "undefined") {
	for (const type of ["pointerdown", "focus", "blur", "keydown", "keyup"]) {
		window.addEventListener?.(type, onUse, true);
	}
}

/** Whether the keyboard is in this chat, or nowhere since the user used it, and on nothing that has a use for it. */
function isIdleIn(view: HTMLElement | null): boolean {
	if (!view?.isConnected || view.closest("[inert], [aria-hidden='true']")) {
		return false;
	}
	const pane = view.closest(PANE) ?? view;
	const active = document.activeElement;
	if (!active || active === document.body) return last.pane === pane;
	if (active === pane) return true;
	if (!view.contains(active) || takesText(active)) return false;
	return active.matches("[data-chat-viewport]") || active === last.clicked;
}

/**
 * Keeps the keyboard in the chat's message box. A click on a message puts it
 * in the list of them, where Return does nothing. The box takes it back after
 * the click, or at the next key when the user selected text to copy. A button keeps
 * it, unless the user only clicked it. Returns the view's click handler.
 */
export function useBoxKeys(
	viewRef: RefObject<HTMLElement | null>,
	isActive: boolean,
	focusBox: () => HTMLElement | null,
): (event: { target: EventTarget }) => void {
	const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
		if (!isForMessage(event) || resolveHotkeyFromEvent(event)) return;
		if (!isIdleIn(viewRef.current)) return;
		const box = focusSince(last.at, focusBox);
		// The browser types text and pastes where the focus is by then. A Return is the box's own key.
		if (!box || event.key !== "Enter") return;
		swallow(event);
		if (event.repeat) return;
		const { key, code, keyCode } = event;
		box.dispatchEvent(
			new KeyboardEvent("keydown", {
				...{ key, code, keyCode },
				bubbles: true,
				cancelable: true,
			}),
		);
	});
	useEffect(() => {
		if (!isActive) return;
		const listener = (event: KeyboardEvent) => onKeyDown(event);
		window.addEventListener("keydown", listener, true);
		return () => window.removeEventListener("keydown", listener, true);
	}, [isActive]);

	return useCallback(
		({ target }) => {
			if (!viewRef.current?.contains(target as Node)) return;
			// By then a menu that this click opened has the focus.
			requestAnimationFrame(() => {
				const hasSelected = window.getSelection()?.isCollapsed === false;
				if (!hasSelected && isIdleIn(viewRef.current)) focusBox();
			});
		},
		[viewRef, focusBox],
	);
}
