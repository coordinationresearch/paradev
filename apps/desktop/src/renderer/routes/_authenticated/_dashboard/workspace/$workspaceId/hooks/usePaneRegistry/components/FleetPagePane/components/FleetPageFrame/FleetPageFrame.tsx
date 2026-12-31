import { useLingui } from "@lingui/react/macro";
import { applyPageViewportZoom } from "@superset/shared/page-zoom";
import { cn } from "@superset/ui/utils";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
	stepPageZoom,
	zoomablePageFrames,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageFrameZoom";
import {
	FLEET_PAGE_CHANNEL,
	FLEET_PAGE_STORAGE_CHANNEL,
	type FleetPageRequest,
	type FleetPageStorageReply,
} from "shared/types/fleet-pages";
import type { PageChoices } from "../../utils/pageChoices";
import {
	readStorageRequest,
	type StorageRequest,
} from "../../utils/readStorageRequest";
import { readFrameMessage } from "./utils/readFrameMessage";

interface FleetPageFrameProps {
	url: string;
	/** It covers the next version, which is still loading. */
	isCover: boolean;
	zoom: number;
	onZoomChange: (zoom: number) => void;
	onLoad: () => void;
	onFocus: () => void;
	/** The user scrolled, clicked, selected or typed in the page. */
	onTouched: () => void;
	/** The page's saved values, once this is the version on screen. */
	choices: Pick<PageChoices, "hear"> | null;
}

export function FleetPageFrame({
	url,
	isCover,
	zoom,
	onZoomChange,
	onLoad,
	onFocus,
	onTouched,
	choices,
}: FleetPageFrameProps) {
	const { t } = useLingui();
	const frame = useRef<HTMLIFrameElement>(null);
	const onFocusRef = useRef(onFocus);
	onFocusRef.current = onFocus;
	const onTouchedRef = useRef(onTouched);
	onTouchedRef.current = onTouched;
	const choicesRef = useRef(choices);
	choicesRef.current = choices;
	/** Asked while the page loads behind another, and answered once it's on screen. */
	const heldReady = useRef<StorageRequest | null>(null);
	const insetRuler = useRef<HTMLDivElement>(null);
	const sendInsetRef = useRef(() => {});
	/** False until the page keeps its own top clear: the frame then starts lower. */
	const [isFullHeight, setIsFullHeight] = useState(false);
	const onZoomChangeRef = useRef(onZoomChange);
	onZoomChangeRef.current = onZoomChange;
	const zoomRef = useRef(zoom);
	zoomRef.current = zoom;

	const postReplyRef = useRef((reply: FleetPageStorageReply) =>
		frame.current?.contentWindow?.postMessage(
			{ channel: FLEET_PAGE_STORAGE_CHANNEL, v: 1, ...reply },
			"*",
		),
	);

	useEffect(() => {
		const ready = heldReady.current;
		if (!choices || !ready) return;
		heldReady.current = null;
		void choices.hear(ready, postReplyRef.current);
	}, [choices]);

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
			const request = readStorageRequest(event.data);
			if (request) {
				const { current } = choicesRef;
				if (current) void current.hear(request, postReplyRef.current);
				else if (request.op === "ready") heldReady.current = request;
				return;
			}
			const message = readFrameMessage(event.data);
			if (!message) return;
			if (message.type === "pinch") {
				applyPageViewportZoom(element, message.viewport);
			}
			if (message.type === "ready") {
				setIsFullHeight(false);
				sendInsetRef.current();
			}
			if (message.type === "top-inset") setIsFullHeight(true);
			if (message.type === "touched") onTouchedRef.current();
		};
		window.addEventListener("message", onMessage);
		return () => {
			zoomablePageFrames.delete(element);
			window.removeEventListener("message", onMessage);
		};
	}, []);

	useEffect(() => {
		const ruler = insetRuler.current;
		if (!ruler) return;
		const send = () => {
			const request: FleetPageRequest = {
				channel: FLEET_PAGE_CHANNEL,
				type: "top-inset",
				px: ruler.offsetHeight / zoom,
			};
			frame.current?.contentWindow?.postMessage(request, "*");
		};
		sendInsetRef.current = send;
		const observer = new ResizeObserver(send);
		observer.observe(ruler);
		return () => observer.disconnect();
	}, [zoom]);

	// The user's keys go on scrolling in the version that takes the page's place.
	useLayoutEffect(() => {
		const element = frame.current;
		if (!element || !isCover) return;
		return () => {
			if (document.activeElement !== element) return;
			const next = element.parentElement?.nextElementSibling;
			next?.querySelector("iframe")?.focus();
		};
	}, [isCover]);

	return (
		<div
			className={cn(
				"absolute inset-x-0 bottom-0",
				isFullHeight ? "top-0" : "top-[var(--pane-top-inset,0px)]",
				isCover && "z-10",
			)}
		>
			<div
				ref={insetRuler}
				className="pointer-events-none invisible absolute h-[var(--pane-top-inset,0px)]"
			/>
			<iframe
				ref={frame}
				src={url}
				title={t({ message: "Private page" })}
				sandbox="allow-scripts"
				referrerPolicy="no-referrer"
				onLoad={onLoad}
				style={{ zoom }}
				className="ph-no-capture absolute inset-0 size-full border-0 bg-background"
			/>
		</div>
	);
}
