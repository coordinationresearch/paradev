import { useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { isGridToggle } from "../../utils/gridKeys";

/** ⌘⇧F from any dashboard screen opens the grid; pressed on the grid, it goes back. */
export function FleetGridEntry() {
	const router = useRouter();
	const navigate = useNavigate();

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (!isGridToggle(event)) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			if (event.repeat) return;
			if (router.state.location.pathname === "/fleet") {
				router.history.back();
			} else {
				void navigate({ to: "/fleet" });
			}
		};
		// Capture runs before the terminal and before the app's own hotkeys.
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [navigate, router]);

	return null;
}
