import { useLayoutEffect, useRef } from "react";
import type { FleetPageClient } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";

/** Times each look at a page, from the click on its tab. Returns what its frame calls once loaded. */
export function useShownTiming(
	client: FleetPageClient,
	isVisible: boolean,
	viewId: string | undefined,
): (viewId: string) => void {
	const loadedId = useRef<string | null>(null);
	const clickedAt = useRef<number | null>(null);
	const report = (since: number, isAhead: boolean) =>
		client.shown({ ms: Math.max(0, performance.now() - since), isAhead });
	const onVisible = useRef(() => {});
	onVisible.current = () => {
		// React draws a click's change while that click is still being handled.
		const since = window.event?.timeStamp ?? performance.now();
		if (viewId !== undefined && loadedId.current === viewId) {
			requestAnimationFrame(() => report(since, true));
		} else clickedAt.current = since;
	};

	useLayoutEffect(() => {
		if (!isVisible) return;
		onVisible.current();
		return () => {
			clickedAt.current = null;
		};
	}, [isVisible]);

	return (loaded) => {
		loadedId.current = loaded;
		if (clickedAt.current === null) return;
		report(clickedAt.current, false);
		clickedAt.current = null;
	};
}
