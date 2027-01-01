import type { FleetSuggestions } from "main/lib/fleet-asks";
import { useEffect, useState } from "react";
import type { FleetQuestion } from "../../../../utils/fleetAsks";

const isUnseen = () => document.visibilityState === "hidden";

/**
 * The suggested answers to draw for a question. The first ones drawn stay until
 * the question changes, even when the board has newer ones or none, since the user may
 * be reading or reaching for them. Newer ones take their place only while the
 * window can't be seen, or once a press hid the question. The launcher still
 * sends the ones it listed before.
 */
export function useSteadySuggestions(
	ask: FleetQuestion | null,
): FleetSuggestions | undefined {
	const latest = ask?.suggestions;
	const [drawn, setDrawn] = useState({ ask, suggestions: latest });
	const isKept = ask !== null && drawn.ask?.key === ask.key && !isUnseen();
	const suggestions = (isKept && drawn.suggestions) || latest;
	if (drawn.ask !== ask || drawn.suggestions !== suggestions) {
		setDrawn({ ask, suggestions });
	}

	useEffect(() => {
		const onChange = () => {
			if (isUnseen()) setDrawn(({ ask }) => ({ ask, suggestions: undefined }));
		};
		document.addEventListener("visibilitychange", onChange);
		return () => document.removeEventListener("visibilitychange", onChange);
	}, []);
	return suggestions;
}
