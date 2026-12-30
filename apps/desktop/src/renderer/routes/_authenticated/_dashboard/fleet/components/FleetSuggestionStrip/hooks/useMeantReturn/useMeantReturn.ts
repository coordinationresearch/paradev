import {
	type RefObject,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { focusedSince } from "../../../../utils/focusSince";

/** A Return this soon after the answer came into view, or after the user came to it, was meant for something else. */
const MEANT_MS = 500;

/** The agent may redraw its box in two steps. Away for longer, the answer comes to the user anew. */
const REDRAW_MS = 150;

/**
 * Whether a Return can be meant for the answer in the agent's box: the user has had
 * that answer in view, in the terminal with the focus, for long enough to have
 * seen it. `answer` is null while none is in view. After `restart`, the next
 * time it comes into view counts as new, however soon that is.
 * A key counts by when the user pressed it, since a busy window handles it later.
 */
export function useMeantReturn(
	surfaceRef: RefObject<HTMLElement | null>,
	answer: string | null,
): {
	isFocused: boolean;
	isMeant: (at?: number) => boolean;
	restart: () => void;
} {
	const [isFocused, setIsFocused] = useState(false);
	const focusedAt = useRef(0);
	useEffect(() => {
		const surface = surfaceRef.current;
		if (!surface) return;
		const hasFocus = () =>
			document.hasFocus() && surface.contains(document.activeElement);
		const onFocus = () => {
			focusedAt.current = focusedSince();
			setIsFocused(true);
		};
		const onBlur = () => setIsFocused(false);
		// The user may come back from another app to the field the user left, which gets no event of its own.
		const onWindowFocus = () => {
			focusedAt.current = performance.now();
			setIsFocused(hasFocus());
		};
		setIsFocused(hasFocus());
		surface.addEventListener("focusin", onFocus);
		surface.addEventListener("focusout", onBlur);
		window.addEventListener("focus", onWindowFocus);
		return () => {
			surface.removeEventListener("focusin", onFocus);
			surface.removeEventListener("focusout", onBlur);
			window.removeEventListener("focus", onWindowFocus);
		};
	}, [surfaceRef]);

	const shown = useRef({ answer: "", at: 0, leftAt: 0 });
	useLayoutEffect(() => {
		if (answer === null) return;
		const now = performance.now();
		const last = shown.current;
		const isBack = now - last.leftAt <= REDRAW_MS;
		if (last.answer !== answer || !isBack) {
			shown.current = { answer, at: now, leftAt: now };
		}
		return () => {
			shown.current.leftAt = performance.now();
		};
	}, [answer]);

	const restart = useCallback(() => {
		shown.current.answer = "";
	}, []);

	const isMeant = (at = performance.now()) =>
		answer !== null &&
		at - Math.max(shown.current.at, focusedAt.current) >= MEANT_MS;
	return { isFocused, isMeant, restart };
}
