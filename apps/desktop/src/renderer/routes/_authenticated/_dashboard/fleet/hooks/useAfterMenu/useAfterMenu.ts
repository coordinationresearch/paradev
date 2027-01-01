import { useRef } from "react";

/**
 * Runs a menu row's action once the menu has closed and put the keyboard back
 * where it was, so a dialog the action opens returns it there too.
 */
export function useAfterMenu(action: () => void) {
	const isPicked = useRef(false);
	return {
		onSelect: () => {
			isPicked.current = true;
		},
		/** True when the row was picked. */
		onCloseAutoFocus: () => {
			if (!isPicked.current) return false;
			isPicked.current = false;
			// Radix moves the focus right after this event.
			queueMicrotask(action);
			return true;
		},
	};
}
