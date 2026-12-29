import { matchesChord } from "shared/hotkey-chord";

/** What a key does on the open card. The control that does it carries the name in `data-card-key`. */
export type CardKeyName = "open" | "yes" | "reply" | "undo";

const CHORDS: Record<CardKeyName, readonly string[]> = {
	open: ["enter"],
	yes: ["meta+enter"],
	reply: ["tab"],
	// Escape would close the card and still send the answer.
	undo: ["meta+z", "escape"],
};

export function cardKeyOf(event: KeyboardEvent): CardKeyName | null {
	for (const name of Object.keys(CHORDS) as CardKeyName[]) {
		if (CHORDS[name].some((chord) => matchesChord(event, chord))) return name;
	}
	return null;
}

/** How recently the mouse must have moved when a card opens for its keys to be the card's. */
const OPENED_BY_MOUSE_MS = 1500;
/** A nudge of the trackpad this soon after a key is part of the user's typing. */
const TYPING_MS = 700;

export interface LastInput {
	/** When the mouse last moved. */
	movedAt: number;
	/** When the user last pressed a key that wasn't the card's. */
	typedAt: number;
}

/**
 * Whether a card opening now takes keys. One can open with the mouse at rest,
 * when the list moves a row under it while the user types in a terminal.
 */
export function opensWithKeys(
	{ movedAt, typedAt }: LastInput,
	now: number,
): boolean {
	return movedAt > typedAt && now - movedAt < OPENED_BY_MOUSE_MS;
}

/** Whether the mouse moving now gives an open card the keys. */
export function moveTakesKeys(
	{ typedAt }: Pick<LastInput, "typedAt">,
	now: number,
): boolean {
	return now - typedAt > TYPING_MS;
}
