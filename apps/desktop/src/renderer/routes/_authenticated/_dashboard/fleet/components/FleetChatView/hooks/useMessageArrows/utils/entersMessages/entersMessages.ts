import type { TiptapEditorHTMLElement } from "@tiptap/core";
import type { KeyboardEvent } from "react";

/** Whether an arrow leaves the message box for the chat: ↑ on the box's first line, or ⇧↑ in an empty box, where it selects nothing. */
export function entersMessages(event: KeyboardEvent<HTMLElement>): boolean {
	if (event.key !== "ArrowUp" || event.defaultPrevented) return false;
	if (event.metaKey || event.ctrlKey || event.altKey) return false;
	if (event.nativeEvent.isComposing || !(event.target instanceof Element))
		return false;
	const editor = event.target.closest<TiptapEditorHTMLElement>(
		"form [contenteditable='true']",
	)?.editor;
	if (!editor) return false;
	if (editor.isEmpty) return true;
	const { empty, $from } = editor.state.selection;
	return (
		!event.shiftKey &&
		empty &&
		$from.index(0) === 0 &&
		editor.view.endOfTextblock("up")
	);
}
