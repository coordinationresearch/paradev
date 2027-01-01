import { useCallback, useEffect, useRef } from "react";
import { LONGEST_START_MS } from "../../../../utils/startingAgent";

/** Waits until the agent can take a message, or gives false when it takes too long. */
export function useStartWait(
	hasStarted: boolean,
	longestMs = LONGEST_START_MS,
): () => Promise<boolean> {
	const started = useRef(hasStarted);
	const waiting = useRef(new Set<() => void>());
	useEffect(() => {
		started.current = hasStarted;
		if (!hasStarted) return;
		for (const go of waiting.current) go();
		waiting.current.clear();
	}, [hasStarted]);
	return useCallback(async () => {
		if (started.current) return true;
		return new Promise<boolean>((resolve) => {
			const go = () => {
				clearTimeout(timer);
				resolve(true);
			};
			const timer = setTimeout(() => {
				waiting.current.delete(go);
				resolve(false);
			}, longestMs);
			waiting.current.add(go);
		});
	}, [longestMs]);
}
