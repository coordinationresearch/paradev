import { useEffect } from "react";
import { useGridToggle } from "../../hooks/useGridToggle";
import { isGridToggle } from "../../utils/gridKeys";

/** ⌘⇧F from any dashboard screen opens the grid; pressed on the grid, it goes back. */
export function FleetGridEntry() {
	const { toggle } = useGridToggle();

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (!isGridToggle(event)) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			if (!event.repeat) toggle();
		};
		// Capture runs before the terminal and before the app's own hotkeys.
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [toggle]);

	return null;
}
