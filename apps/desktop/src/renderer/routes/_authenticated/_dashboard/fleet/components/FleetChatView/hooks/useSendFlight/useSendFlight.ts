import { type RefObject, useCallback, useLayoutEffect, useRef } from "react";
import { reducesMotion, slidBy } from "../../../../utils/rowSlide";
import { LASTS, type Place, TAIL_AT } from "../../../../utils/sendCurve";
import { type Press, sendCopy } from "./sendCopy";

/** How long the bubble can take to draw after Return, and to settle after its copy lands. */
const DRAWS_WITHIN_MS = 1_000;
const SETTLES_WITHIN = 0.25;

function placeIn(sky: HTMLElement, element: Element): Place {
	const from = sky.getBoundingClientRect();
	const { left, top, width, height } = element.getBoundingClientRect();
	return { left: left - from.left, top: top - from.top, width, height };
}

/** Where the bubble comes to rest once the chat has scrolled and its rows have slid. */
function restIn(sky: HTMLElement, bubble: HTMLElement): Place {
	const place = placeIn(sky, bubble);
	const row = bubble.closest("[data-message-id]");
	const viewport = bubble.closest("[data-chat-viewport]");
	const left = viewport
		? viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop
		: 0;
	const slid = row ? slidBy(row) : 0;
	return { ...place, top: place.top - slid - Math.max(0, left) };
}

/**
 * The user's words leave the message box as the bubble, as on the phone. `press`
 * remembers the box before it empties, and `leave` says which message its
 * words became.
 */
export function useSendFlight(
	rootRef: RefObject<HTMLElement | null>,
	skyRef: RefObject<HTMLElement | null>,
	outboxIds: readonly string[],
) {
	const pressed = useRef<Press & { id?: string; at: number }>(null);
	const land = useRef<(() => void) | null>(null);

	const press = useCallback(() => {
		pressed.current = null;
		const sky = skyRef.current;
		const box = rootRef.current?.querySelector<HTMLElement>("[data-chat-box]");
		const editor = box?.querySelector("[contenteditable]");
		if (!sky || !box || !editor || reducesMotion()) return;
		const field = placeIn(sky, box);
		if (field.width === 0) return;
		const words = placeIn(sky, editor.firstElementChild ?? editor);
		pressed.current = { box, field, words, at: performance.now() };
	}, [rootRef, skyRef]);

	const leave = useCallback((id: string) => {
		if (pressed.current) pressed.current.id = id;
	}, []);

	const waiting = outboxIds.join(" ");
	useLayoutEffect(() => {
		const from = pressed.current;
		const sky = skyRef.current;
		if (!from?.id || !sky || !waiting.split(" ").includes(from.id)) return;
		pressed.current = null;
		if (performance.now() - from.at > DRAWS_WITHIN_MS) return;
		const bubble = rootRef.current?.querySelector(
			`[data-find-item="${CSS.escape(from.id)}"]`,
		)?.parentElement;
		if (!bubble) return;

		land.current?.();
		const copy = sendCopy(from, bubble, restIn(sky, bubble));
		sky.append(copy.root);
		bubble.style.opacity = "0";
		copy.box.dataset.wordsLeaving = "";
		let frame = 0;
		const done = () => {
			cancelAnimationFrame(frame);
			copy.root.remove();
			delete copy.box.dataset.wordsLeaving;
			bubble.style.opacity = "";
			land.current = null;
		};
		land.current = done;
		let startedAt: number | null = null;
		const follow = (now: number) => {
			startedAt ??= now;
			const seconds = (now - startedAt) / 1000;
			const rest = restIn(sky, bubble);
			const isThere = Math.abs(placeIn(sky, bubble).top - rest.top) < 1;
			if (
				!bubble.isConnected ||
				seconds >= LASTS + SETTLES_WITHIN ||
				(seconds >= LASTS && isThere)
			) {
				done();
				return;
			}
			if (seconds > TAIL_AT) delete copy.box.dataset.wordsLeaving;
			copy.follow(rest, placeIn(sky, copy.box).top, seconds);
			frame = requestAnimationFrame(follow);
		};
		frame = requestAnimationFrame(follow);
	}, [waiting, rootRef, skyRef]);
	useLayoutEffect(() => () => land.current?.(), []);

	return { press, leave };
}
