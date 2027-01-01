import { Toaster } from "@superset/ui/sonner";
import { useState } from "react";
import { createPortal } from "react-dom";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useTheme } from "renderer/stores/theme/store";
import { durationFor, isError } from "./utils/toastTiming";

export function ThemedToaster() {
	const theme = useTheme();
	// The page loses focus to a browser pane inside this window, so main says.
	const [isInFront, setIsInFront] = useState(true);
	electronTrpc.window.onFleetFront.useSubscription(undefined, {
		onData: setIsInFront,
	});
	// A native browser view gives way only to layers outside the app root.
	return createPortal(
		<Toaster
			durationFor={durationFor}
			expand
			isHeld={(toast) => !isInFront && isError(toast)}
			theme={theme?.type ?? "dark"}
		/>,
		document.body,
	);
}
