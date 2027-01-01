import { useCallback, useRef, useState } from "react";
import { flushSync } from "react-dom";

/** An element's width, in the frame it changes: `[ref for the element, its width]`. */
export function useWidth(): [(element: HTMLElement | null) => void, number] {
	const [width, setWidth] = useState(0);
	const observer = useRef<ResizeObserver | null>(null);
	const ref = useCallback((element: HTMLElement | null) => {
		observer.current?.disconnect();
		observer.current = null;
		if (!element) {
			setWidth(0);
			return;
		}
		setWidth(element.offsetWidth);
		observer.current = new ResizeObserver(() =>
			flushSync(() => setWidth(element.offsetWidth)),
		);
		observer.current.observe(element);
	}, []);
	return [ref, width];
}
