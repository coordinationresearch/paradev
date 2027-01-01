import { type RefObject, useEffect, useState } from "react";
import { useMaxGlassTheme } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useMaxGlassTheme";
import {
	FLEET_PAGE_CHANNEL,
	type FleetPageMessage,
	type FleetPageRequest,
} from "shared/types/fleet-pages";

/**
 * Asks the page framed in `container` for a clear ground on Max glass. The
 * main process gives it the script that answers (main/lib/cloud-page-glass).
 */
export function usePageGlass(container: RefObject<HTMLElement | null>) {
	const theme = useMaxGlassTheme();
	const [isClear, setIsClear] = useState(false);

	useEffect(() => {
		const frame = () => container.current?.querySelector("iframe");
		const ask = () => {
			const request: FleetPageRequest = {
				channel: FLEET_PAGE_CHANNEL,
				type: "glass",
				theme,
			};
			frame()?.contentWindow?.postMessage(request, "*");
		};
		const onMessage = ({ source, data }: MessageEvent) => {
			if (!source || source !== frame()?.contentWindow) return;
			const message = data as Partial<FleetPageMessage> | null;
			if (message?.channel !== FLEET_PAGE_CHANNEL) return;
			if (message.type === "ready") {
				setIsClear(false);
				ask();
			}
			if (message.type === "glass") setIsClear(message.isClear === true);
		};
		// A page's stylesheet can arrive after it first answered.
		const onLoad = (event: Event) => {
			if (event.target === frame()) ask();
		};
		window.addEventListener("message", onMessage);
		document.addEventListener("load", onLoad, true);
		ask();
		return () => {
			window.removeEventListener("message", onMessage);
			document.removeEventListener("load", onLoad, true);
		};
	}, [container, theme]);

	return { theme, isClear };
}
