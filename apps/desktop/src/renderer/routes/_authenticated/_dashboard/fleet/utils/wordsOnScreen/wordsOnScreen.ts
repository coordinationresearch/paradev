/** Words on screen for less than this weren't read. For as long after them, ⌥↩ may still be meant for them. */
const READ_MS = 500;

/** The words this window draws. `since` is null until a frame has them. */
let shown: {
	key: string;
	since: number | null;
	isWhole: () => boolean;
} | null = null;
let goneAt = Number.NEGATIVE_INFINITY;

/**
 * Words came on screen, and the user looks at them anew each time the user comes back to
 * the window. They can't be read while `isWhole` says that a part is out of
 * sight. Returns their way out.
 */
export function showWords(key: string, isWhole: () => boolean): () => void {
	const words = { key, since: null as number | null, isWhole };
	shown = words;
	let frame = 0;
	const start = () => {
		words.since = null;
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(() => {
			words.since = performance.now();
		});
	};
	start();
	window.addEventListener("focus", start);
	document.addEventListener("visibilitychange", start);
	return () => {
		cancelAnimationFrame(frame);
		window.removeEventListener("focus", start);
		document.removeEventListener("visibilitychange", start);
		if (shown === words) shown = null;
		goneAt = performance.now();
	};
}

/** Whether exactly these words were on screen long enough to read. */
export const wereWordsRead = (key: string) =>
	shown?.key === key &&
	shown.since !== null &&
	performance.now() - shown.since >= READ_MS &&
	shown.isWhole();

/** Whether words are on screen, or were a moment ago. ⌥↩ means nothing else then. */
export const areWordsAround = () =>
	shown !== null || performance.now() - goneAt < READ_MS;
