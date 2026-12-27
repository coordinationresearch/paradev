import { useIsTabVisible } from "@superset/panes";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import {
	type SavedCopy,
	terminalRuntimeRegistry,
} from "renderer/lib/terminal/terminal-runtime-registry";
import { paneLinks } from "../../utils/paneLinks";

/**
 * Tells the workspace's connection pill while this pane waits for its live
 * session. False when the pill doesn't speak for it: a cloud workspace has no
 * pill, and a terminal that gave up waits for nothing.
 */
export function usePaneLink({
	workspaceId,
	terminalId,
	paneId,
	copy,
	attached,
	hasPill,
	mountedAt,
}: {
	workspaceId: string;
	terminalId: string;
	paneId: string;
	copy: SavedCopy | null;
	attached: boolean;
	hasPill: boolean;
	mountedAt: number;
}): boolean {
	const isVisible = useIsTabVisible();
	const subscribe = useCallback(
		(listener: () => void) =>
			terminalRuntimeRegistry.onStateChange(terminalId, listener, paneId),
		[terminalId, paneId],
	);
	const connection = useSyncExternalStore(subscribe, () =>
		terminalRuntimeRegistry.isConnectionTerminated(terminalId, paneId)
			? "ended"
			: terminalRuntimeRegistry.getConnectionState(terminalId, paneId),
	);
	const isDown = connection === "connecting" || connection === "closed";
	const isLive = connection === "open" && copy === null;
	const wasLive = useRef(false);
	useEffect(() => {
		if (isLive) wasLive.current = true;
	}, [isLive]);
	const isWaiting = copy !== null || !attached || isDown;
	const speaks = hasPill && connection !== "ended";
	const isReported = isVisible && speaks && isWaiting;
	const phase = copy?.phase ?? "waiting";
	const savedAt = copy?.savedAt ?? null;
	const downSince = copy?.downSince ?? (attached ? null : mountedAt);
	useEffect(() => {
		if (!isReported) return;
		return paneLinks.report(paneId, {
			workspaceId,
			phase,
			since: downSince ?? Date.now(),
			savedAt,
			wasLive: wasLive.current,
		});
	}, [isReported, paneId, workspaceId, phase, downSince, savedAt]);
	return speaks;
}
