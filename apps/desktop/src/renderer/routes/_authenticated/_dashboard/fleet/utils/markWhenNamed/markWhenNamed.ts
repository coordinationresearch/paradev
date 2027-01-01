import { priorityState } from "../priority";
import type { Priority } from "../queue";
import { splitEmoji } from "../splitEmoji";

const LOOK_EVERY_MS = 1_000;
/** A name that never gets an emoji, such as one the user typed, is marked as it is. */
const NAMED_WITHIN_MS = 90_000;

interface Row {
	name: string;
	tags?: readonly string[] | null;
}

const sleep = (ms: number) =>
	new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Marks a new workspace once it has its own name. The host names it seconds
 * after the create, and any rename before that, the mark included, cancels it.
 * A mark set in the meantime wins.
 */
export async function markWhenNamed(
	level: Priority,
	{
		row,
		mark,
		now = Date.now,
		wait = sleep,
	}: {
		row: () => Row | undefined;
		mark: () => Promise<void>;
		now?: () => number;
		wait?: (ms: number) => Promise<void>;
	},
): Promise<void> {
	const end = now() + NAMED_WITHIN_MS;
	let first: Priority | null | undefined;
	for (;;) {
		const shown = row();
		if (shown) {
			const current = priorityState(shown).mark;
			if (first === undefined) first = current;
			if (current === level || current !== first) return;
			if (splitEmoji(shown.name).emoji || now() >= end) return mark();
		} else if (now() >= end) return;
		await wait(LOOK_EVERY_MS);
	}
}
