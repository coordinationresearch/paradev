import { boxDraft, waitingBoxRow } from "@superset/shared/fleet-answer-box";
import type { Terminal } from "@xterm/xterm";
import { useEffect } from "react";
import { useFleetAsksStore } from "../../../../utils/fleetAsks";
import { liveRows } from "../../utils/liveRows";

/**
 * Tells the store what the agent's box shows while the user has something begun in
 * it, so the question that hid comes back once the user has erased it all.
 */
export function useDraftDrawn(terminal: Terminal | null, place: string | null) {
	const begun = useFleetAsksStore((state) =>
		place === null ? undefined : state.begun.get(place),
	);
	useEffect(() => {
		if (!terminal || place === null || !begun) return;
		const read = () => {
			const live = liveRows(terminal);
			if (!live) return;
			const { drew } = useFleetAsksStore.getState();
			if (waitingBoxRow(live.rows) !== null) return drew(place, "");
			const draft = boxDraft(live.rows);
			// An empty box of an agent at work isn't one that waits for an answer.
			if (draft) drew(place, draft);
		};
		// A key can change what the user has begun and leave the box as it was.
		read();
		const wait = begun.until - Date.now();
		const timer = wait > 0 ? setTimeout(read, wait + 1) : undefined;
		const listeners = [terminal.onRender(read), terminal.onScroll(read)];
		return () => {
			clearTimeout(timer);
			for (const listener of listeners) listener.dispose();
		};
	}, [terminal, place, begun]);
}
