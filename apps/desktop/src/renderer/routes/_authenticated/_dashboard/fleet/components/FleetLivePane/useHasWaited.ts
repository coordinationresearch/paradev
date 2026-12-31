import { useEffect, useRef, useState } from "react";

/**
 * Whether this wait has lasted `afterMs`. A new limit counts from the start of
 * the wait, and a wait that has lasted long enough stays so until it ends.
 */
export function useHasWaited(isWaiting: boolean, afterMs: number): boolean {
	const [hasWaited, setHasWaited] = useState(false);
	const since = useRef(0);
	useEffect(() => {
		if (!isWaiting) return;
		since.current = performance.now();
		return () => setHasWaited(false);
	}, [isWaiting]);
	useEffect(() => {
		if (!isWaiting || hasWaited) return;
		const left = since.current + afterMs - performance.now();
		const timer = setTimeout(() => setHasWaited(true), left);
		return () => clearTimeout(timer);
	}, [isWaiting, hasWaited, afterMs]);
	return hasWaited;
}
