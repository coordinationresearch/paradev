import { useEffect } from "react";
import { useHotkey } from "renderer/hotkeys";
import { useUndoStack } from "renderer/stores/undo-stack";

/** Keys a text editor may handle itself, so no `input` event follows them. */
const EDITING_KEYS = new Set(["Backspace", "Delete", "Enter"]);
const EDITS = ["input", "paste", "cut", "drop", "keydown"];

/** The text field an event is in. A terminal has no undo of its own for ⌘Z. */
function fieldOf({ target }: Event): HTMLElement | null {
	if (!(target instanceof HTMLElement)) return null;
	if (target.classList.contains("xterm-helper-textarea")) return null;
	if (target.isContentEditable) {
		return target.closest<HTMLElement>("[contenteditable]") ?? target;
	}
	return target.closest<HTMLElement>("input, textarea, select");
}

/** Where the user last changed text, and when. */
const lastEdit = { field: null as HTMLElement | null, at: 0 };
function noteEdit(event: Event) {
	if (event instanceof KeyboardEvent && !EDITING_KEYS.has(event.key)) return;
	const field = fieldOf(event);
	if (!field) return;
	lastEdit.field = field;
	lastEdit.at = Date.now();
}

/**
 * Whether ⌘Z is for the text field the user is in. Fleet: a chat that opens takes the
 * keyboard, so a field having it says nothing. It's the user's text's when the user changed
 * that since the archive or the closed chat that ⌘Z would bring back.
 */
function isForText(event: KeyboardEvent): boolean {
	const { target } = event;
	const isTerminal =
		target instanceof HTMLElement &&
		target.classList.contains("xterm-helper-textarea");
	if (isTerminal) return !event.metaKey;
	const field = fieldOf(event);
	if (!field) return false;
	const latest = useUndoStack.getState().entries.at(-1);
	return !latest || (lastEdit.field === field && lastEdit.at > latest.at);
}

/** Global Undo for the last reversible action (archive, closed chats). */
export function UndoMount() {
	const canUndo = useUndoStack((state) => state.entries.length > 0);
	useEffect(() => {
		for (const type of EDITS) window.addEventListener(type, noteEdit, true);
		return () => {
			for (const type of EDITS)
				window.removeEventListener(type, noteEdit, true);
		};
	}, []);
	useHotkey("UNDO", () => useUndoStack.getState().undoLatest(), {
		enabled: canUndo,
		ignoreEventWhen: isForText,
		// Before the field's own editor, which would undo older words too.
		eventListenerOptions: { capture: true },
	});
	return null;
}
