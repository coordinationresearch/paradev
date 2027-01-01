import { useState } from "react";
import { TAKE } from "../../../../utils/fleetAsks";

/** An ↑ this soon after the last step is one too many, not the agent's own. */
const OVERSHOT_MS = 1_000;

const NONE: readonly number[] = [];

/**
 * Which answer is in the box: the recommendation, or the one the user stepped to.
 * Another question, or other answers to it, starts at the recommendation.
 */
export function useShownAnswer(
	/** Which question and answers these are. */
	answers: string,
	/** The answers after the recommendation, in their order. */
	others: readonly number[],
	/** Opens them all, for the ones too long for the box. */
	openAll: () => void,
) {
	const [stepped, setStepped] = useState({
		answers,
		n: TAKE,
		at: Number.NEGATIVE_INFINITY,
		tooLong: NONE,
		by: 1 as 1 | -1,
	});
	const all = [TAKE, ...others];
	const isStill = stepped.answers === answers;
	const n = isStill && all.includes(stepped.n) ? stepped.n : TAKE;
	const at = all.indexOf(n);
	const tooLong = isStill ? stepped.tooLong : NONE;
	const show = (n: number, by: 1 | -1 = 1, long = tooLong) =>
		setStepped({ answers, n, at: performance.now(), tooLong: long, by });
	const fits = (n: number) => !tooLong.includes(n);
	const below = all.slice(at + 1).find(fits);
	return {
		n,
		/** Its place among them all, from 1. */
		place: at + 1,
		count: all.length,
		/** Which way the user last went. */
		by: isStill ? stepped.by : 1,
		show: (n: number) => show(n),
		/** The one on show doesn't fit the box, so the user reads it where they all are. The arrows pass it from then on. */
		passTooLong: () => {
			show(TAKE, 1, [...tooLong.filter((long) => long !== n), n]);
			openAll();
		},
		/** Goes one down or up, and says whether that key was for the answers. */
		step: (by: 1 | -1): boolean => {
			if (all.length === 1) return false;
			const next = by === 1 ? below : all.slice(0, at).findLast(fits);
			if (next !== undefined) {
				show(next, by);
				return true;
			}
			if (by === 1 && tooLong.length > 0) openAll();
			// Over the first one, ↑ is the agent's: it brings back the user's last message.
			const isOvershot =
				isStill && performance.now() - stepped.at < OVERSHOT_MS;
			return by === 1 || isOvershot;
		},
		/** Goes to the next one or the one before, and round past the end. */
		turn: (by: 1 | -1) => show(all.at((at + by) % all.length) ?? TAKE, by),
		/** For a click, which has no way back up. */
		next: () => {
			show(below ?? TAKE);
			if (below === undefined && tooLong.length > 0) openAll();
		},
	};
}
