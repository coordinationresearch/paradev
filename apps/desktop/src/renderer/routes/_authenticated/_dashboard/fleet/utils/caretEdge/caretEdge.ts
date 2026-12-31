/** The first or last line drawn in a node, from its innermost text, since a block's own box holds all its lines. */
function lineOf(node: Node, side: "first" | "last"): DOMRect | undefined {
	const inner = side === "first" ? node.firstChild : node.lastChild;
	if (inner) return lineOf(inner, side);
	const range = document.createRange();
	range.selectNodeContents(node);
	const rects = node instanceof Element ? node : range;
	return [...rects.getClientRects()].at(side === "first" ? 0 : -1);
}

/** Where the caret is drawn. Between two nodes it has no place of its own, so the line beside it stands in. */
function caretRect({ focusNode, focusOffset }: Selection): DOMRect | undefined {
	if (!focusNode) return undefined;
	const range = document.createRange();
	range.setStart(focusNode, focusOffset);
	const drawn = range.getClientRects()[0];
	if (drawn) return drawn;
	const next = focusNode.childNodes[focusOffset];
	return next ? lineOf(next, "first") : lineOf(focusNode, "last");
}

/** Whether the caret is on the first line as drawn (step -1) or the last (step 1), so an arrow has no line to go to. */
export function isCaretAtEdge(editor: Element, step: -1 | 1): boolean {
	const selection = document.getSelection();
	const caret = selection && caretRect(selection);
	const first = editor.firstElementChild?.getBoundingClientRect();
	const last = editor.lastElementChild?.getBoundingClientRect();
	if (!caret || !first || !last) return true;
	const room = step < 0 ? caret.top - first.top : last.bottom - caret.bottom;
	return room <= caret.height;
}
