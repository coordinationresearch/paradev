/** The overlay only shows a hint, so it waits longer than the launcher's 350 ms. */
export const GUESS_AFTER_MS = 700;
/** Each guess can cost a model call. */
export const MAX_GUESSES = 6;
const MIN_WORDS = 3;

export interface SuggestedProject {
	id: string;
	name: string;
}

/** Whether a prompt is long enough to guess from. */
export function isGuessable(prompt: string) {
	return prompt.split(/\s+/).filter(Boolean).length >= MIN_WORDS;
}

/** The project a guess names, only when the launcher was sure of it. */
export function sureProject({
	project,
	sure,
	source,
}: {
	project: SuggestedProject | null;
	sure: boolean;
	source: string;
}): SuggestedProject | null {
	return sure && (source === "model" || source === "prefix") ? project : null;
}

/** The project to offer, under the picker's name for it. Null when there is nothing to switch to. */
export function suggestedProject(
	guess: SuggestedProject | null,
	selectedId: string | null,
	projects: readonly SuggestedProject[],
): SuggestedProject | null {
	if (!guess || guess.id === selectedId) return null;
	return projects.find(({ id }) => id === guess.id) ?? null;
}

export interface TabPress {
	key: string;
	/** Shift, Control, Option or Command is down. */
	modified: boolean;
	composing: boolean;
	inPrompt: boolean;
	/** The "/" or "@" menu, where Tab completes. */
	menuOpen: boolean;
	/** The caret is in a list item, where Tab indents. */
	inList: boolean;
}

/** Whether a key press takes the suggestion. Everywhere else Tab keeps its own use. */
export function takesSuggestion(press: TabPress): boolean {
	return (
		press.key === "Tab" &&
		!press.modified &&
		!press.composing &&
		press.inPrompt &&
		!press.menuOpen &&
		!press.inList
	);
}
