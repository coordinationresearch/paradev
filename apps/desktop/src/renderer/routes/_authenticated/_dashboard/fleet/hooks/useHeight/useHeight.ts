import { useCallback, useRef, useState } from "react";

/** An element's height as it changes: `[ref for the element, its height]`. */
export function useHeight(): [(element: HTMLElement | null) => void, number] {
	const [height, setHeight] = useState(0);
	const observer = useRef<ResizeObserver | null>(null);
	const ref = useCallback((element: HTMLElement | null) => {
		observer.current?.disconnect();
		observer.current = null;
		if (!element) {
			setHeight(0);
			return;
		}
		setHeight(element.offsetHeight);
		observer.current = new ResizeObserver(() =>
			setHeight(element.offsetHeight),
		);
		observer.current.observe(element);
	}, []);
	return [ref, height];
}
