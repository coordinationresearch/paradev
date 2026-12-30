/** Words on screen for less than this weren't read. For as long after them, ⌥↩ may still be meant for them. */
const READ_MS = 500;
const LOOK_MS = 100;
/** With no look for this long, nobody knows what was on screen in between. */
const GAP_MS = 1_000;

interface ShownWords {
	key: string;
	isCard: boolean;
	/** Since when nothing the user sees of them has changed. Null until they are painted. */
	since: number | null;
	/** Looks again, and starts anew when something changed. Whether they may be sent as they are. */
	look: () => boolean;
}

/** The words this window draws. */
const shown = new Set<ShownWords>();
let goneAt = Number.NEGATIVE_INFINITY;

/**
 * Words came on screen. `see` describes what the user sees of them, such as where
 * they are, or is null while a part is out of sight. Any change there starts the user's
 * reading anew, and so does coming back to the window. Returns their way out.
 */
export function showWords(
	key: string,
	see: () => string | null,
	/** They are in the chat, where ⌥↩ sends nothing, so other terminals keep it. */
	{ isCard = false } = {},
): () => void {
	let last: string | null = null;
	let lookedAt = Number.NEGATIVE_INFINITY;
	let frame = 0;
	const words: ShownWords = {
		key,
		isCard,
		since: null,
		look: () => {
			const now = performance.now();
			const seen = see();
			const isSame = seen !== null && seen === last && now - lookedAt <= GAP_MS;
			last = seen;
			lookedAt = now;
			if (!isSame && words.since !== null) start();
			return seen !== null;
		},
	};
	/** Counts from when the user can see them as they are now. */
	const start = () => {
		words.since = null;
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(() => {
			const drawn = see();
			// A frame is painted after its callbacks, so only the next one's know that it was.
			frame = requestAnimationFrame(() => {
				last = see();
				if (last !== drawn) return start();
				lookedAt = performance.now();
				words.since = lookedAt;
			});
		});
	};
	shown.add(words);
	start();
	const timer = setInterval(words.look, LOOK_MS);
	window.addEventListener("focus", start);
	document.addEventListener("visibilitychange", start);
	return () => {
		cancelAnimationFrame(frame);
		clearInterval(timer);
		window.removeEventListener("focus", start);
		document.removeEventListener("visibilitychange", start);
		shown.delete(words);
		if (!isCard) goneAt = performance.now();
	};
}

/**
 * The one rule for the user's yes. A press counts when, as it began, exactly these
 * words had been on screen unchanged for long enough to read, and they still
 * are. `at` is the time of the event that began the press, since a busy window
 * handles it later. Words on a card never answer for the ones over a row.
 */
export function countsAsYes({
	key,
	at,
	isCard = false,
	quietSince = Number.NEGATIVE_INFINITY,
}: {
	key: string;
	at: number;
	isCard?: boolean;
	/** For a Return: since when the user did nothing else where the user pressed it. */
	quietSince?: number;
}): boolean {
	if (!(at > 0 && at <= performance.now())) return false;
	return [...shown].some(
		(words) =>
			words.key === key &&
			words.isCard === isCard &&
			words.look() &&
			words.since !== null &&
			at - Math.max(words.since, quietSince) >= READ_MS,
	);
}

/** Whether words are over a row, or were a moment ago. ⌥↩ means nothing else then. */
export const areWordsAround = () =>
	[...shown].some(({ isCard }) => !isCard) ||
	performance.now() - goneAt < READ_MS;
