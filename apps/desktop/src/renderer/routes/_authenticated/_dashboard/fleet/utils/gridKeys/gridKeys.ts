type KeyPress = Pick<
	KeyboardEvent,
	"code" | "metaKey" | "shiftKey" | "ctrlKey" | "altKey"
>;

export type GridAction =
	| { type: "focus"; slot: number }
	| { type: "open" }
	| { type: "skip" };

function isCommand(event: KeyPress): boolean {
	return event.metaKey && !event.ctrlKey && !event.altKey;
}

/** ⌘⇧F opens the grid from any screen, and leaves it again. */
export function isGridToggle(event: KeyPress): boolean {
	return isCommand(event) && event.shiftKey && event.code === "KeyF";
}

export function gridAction(event: KeyPress): GridAction | null {
	if (!isCommand(event)) return null;
	// Not ⌘⇧Return: a global shortcut can take it before any app does.
	if (event.code === "Enter" && !event.shiftKey) return { type: "open" };
	if (event.code === "KeyX" && event.shiftKey) return { type: "skip" };
	const digit = /^Digit([1-4])$/.exec(event.code);
	if (digit && !event.shiftKey) {
		return { type: "focus", slot: Number(digit[1]) - 1 };
	}
	return null;
}
