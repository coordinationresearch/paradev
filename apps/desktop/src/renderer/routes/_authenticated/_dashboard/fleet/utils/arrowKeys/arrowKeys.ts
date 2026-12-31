import type { TiptapEditorHTMLElement } from "@tiptap/core";
import { Selection } from "@tiptap/pm/state";
import type { KeyboardEvent } from "react";

const ARROWS = {
	ArrowLeft: "left",
	ArrowRight: "right",
	ArrowUp: "up",
	ArrowDown: "down",
} as const;
export type Arrow = (typeof ARROWS)[keyof typeof ARROWS];

const isArrow = (key: string): key is keyof typeof ARROWS => key in ARROWS;

/** The arrow of a key pressed alone, that nothing has used yet. */
export function plainArrow(event: KeyboardEvent): Arrow | null {
	const { key, metaKey, ctrlKey, altKey, shiftKey } = event;
	if (event.defaultPrevented || event.nativeEvent.isComposing) return null;
	if (metaKey || ctrlKey || altKey || shiftKey || !isArrow(key)) return null;
	return ARROWS[key];
}

/** The arrow that has no more text to move over: ← before the first character, → after the last, and the other way round in right-to-left text. A held key stops there. */
export function textEdge(event: KeyboardEvent): "left" | "right" | null {
	const arrow = plainArrow(event);
	if (event.repeat || (arrow !== "left" && arrow !== "right")) return null;
	const editor =
		event.target instanceof Element
			? event.target.closest<TiptapEditorHTMLElement>(
					"[contenteditable='true']",
				)?.editor
			: null;
	if (!editor) return null;
	const { doc, selection } = editor.state;
	const start = Selection.atStart(doc);
	const end = Selection.atEnd(doc);
	const isBlankLine = selection.$head.parent.content.size === 0;
	const edges = isBlankLine ? [arrow === "left" ? start : end] : [start, end];
	const isEdge = selection.empty && edges.some((edge) => selection.eq(edge));
	return isEdge && editor.view.endOfTextblock(arrow) ? arrow : null;
}

/** How far `to` is from `from` in an arrow's direction, or null when it isn't there. What is out of line is farther. */
function distance(from: DOMRect, to: DOMRect, arrow: Arrow): number | null {
	const isAcross = arrow === "left" || arrow === "right";
	const ahead = {
		left: from.left - to.right,
		right: to.left - from.right,
		up: from.top - to.bottom,
		down: to.top - from.bottom,
	}[arrow];
	if (ahead < -1) return null;
	const [aside, middles] = isAcross
		? [
				Math.max(from.top - to.bottom, to.top - from.bottom, 0),
				from.top + from.bottom - to.top - to.bottom,
			]
		: [
				Math.max(from.left - to.right, to.left - from.right, 0),
				from.left + from.right - to.left - to.right,
			];
	return ahead + aside * 3 + Math.abs(middles) / 100;
}

/** Moves the keyboard to the nearest button that way in `root`, or to the picked or first one when it is on none. False when there is none. */
export function focusNext(root: Element, arrow: Arrow): boolean {
	const buttons = [
		...root.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]"),
	].filter(
		(button) =>
			button.checkVisibility({ visibilityProperty: true }) &&
			!button.closest("[inert]"),
	);
	const from = buttons.find((button) => button === document.activeElement);
	if (!from) {
		const first =
			buttons.find((button) => button.ariaPressed === "true") ?? buttons[0];
		first?.focus();
		return first !== undefined;
	}
	const at = from.getBoundingClientRect();
	let next: HTMLElement | null = null;
	let least = Number.POSITIVE_INFINITY;
	for (const button of buttons) {
		if (button === from) continue;
		const far = distance(at, button.getBoundingClientRect(), arrow);
		if (far === null || far >= least) continue;
		next = button;
		least = far;
	}
	next?.focus();
	return next !== null;
}
