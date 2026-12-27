import { useLingui } from "@lingui/react/macro";
import { applyPageViewportZoom } from "@superset/shared/page-zoom";
import { useEffect, useRef } from "react";
import {
	stepPageZoom,
	zoomablePageFrames,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageFrameZoom";
import {
	FLEET_PAGE_CHANNEL,
	type FleetPageMessage,
	type FleetPageRequest,
} from "shared/types/fleet-pages";

interface FleetPageFrameProps {
	url: string;
	zoom: number;
	onZoomChange: (zoom: number) => void;
	onLoad: () => void;
	/** The user scrolled, clicked or typed in the page. */
	onTouch: () => void;
	onFocus: () => void;
}

export function FleetPageFrame({
	url,
	zoom,
	onZoomChange,
	onLoad,
	onTouch,
	onFocus,
}: FleetPageFrameProps) {
	const { t } = useLingui();
	const frame = useRef<HTMLIFrameElement>(null);
	const onFocusRef = useRef(onFocus);
	onFocusRef.current = onFocus;
	const onTouchRef = useRef(onTouch);
	onTouchRef.current = onTouch;
	const onZoomChangeRef = useRef(onZoomChange);
	onZoomChangeRef.current = onZoomChange;
	const zoomRef = useRef(zoom);
	zoomRef.current = zoom;

	// A click inside the frame reaches this window only as a loss of focus.
	useEffect(() => {
		const onBlur = () => {
			if (document.activeElement === frame.current) onFocusRef.current();
		};
		window.addEventListener("blur", onBlur);
		return () => window.removeEventListener("blur", onBlur);
	}, []);

	useEffect(() => {
		const element = frame.current;
		if (!element) return;
		zoomablePageFrames.set(element, (direction) => {
			if (direction === "reset") {
				const request: FleetPageRequest = {
					channel: FLEET_PAGE_CHANNEL,
					type: "reset-pinch",
				};
				// The frame's origin is opaque, so no address can name it.
				element.contentWindow?.postMessage(request, "*");
			}
			const next = stepPageZoom(zoomRef.current, direction);
			if (next === zoomRef.current) return;
			// A held key steps again before the next render.
			zoomRef.current = next;
			onZoomChangeRef.current(next);
		});
		const onMessage = (event: MessageEvent) => {
			if (event.source !== element.contentWindow) return;
			const message = event.data as FleetPageMessage | null;
			if (message?.channel !== FLEET_PAGE_CHANNEL) return;
			if (message.type === "touch") onTouchRef.current();
			else if (message.type === "pinch" && message.viewport) {
				applyPageViewportZoom(element, message.viewport);
			}
		};
		window.addEventListener("message", onMessage);
		return () => {
			zoomablePageFrames.delete(element);
			window.removeEventListener("message", onMessage);
		};
	}, []);

	return (
		<iframe
			ref={frame}
			src={url}
			title={t({ message: "Private page" })}
			sandbox="allow-scripts"
			referrerPolicy="no-referrer"
			onLoad={onLoad}
			style={{ zoom }}
			className="ph-no-capture size-full border-0 bg-background"
		/>
	);
}
