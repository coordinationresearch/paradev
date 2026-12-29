import { useEffect, useRef } from "react";

/** Reports the version that a newer one of the same page took the place of. */
export function useReplacedVersion(
	current: { id: string; version: number } | undefined,
	onReplaced: ((version: number) => void) | undefined,
): void {
	const onReplacedRef = useRef(onReplaced);
	onReplacedRef.current = onReplaced;
	const last = useRef<{ id: string; version: number } | null>(null);
	const id = current?.id;
	const version = current?.version;
	useEffect(() => {
		if (id === undefined || version === undefined) return;
		const before = last.current;
		last.current = { id, version };
		if (before?.id === id && before.version < version) {
			onReplacedRef.current?.(before.version);
		}
	}, [id, version]);
}
