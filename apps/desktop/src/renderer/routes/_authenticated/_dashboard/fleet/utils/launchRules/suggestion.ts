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

/** How many projects the list under the prompt has, as in the launcher. */
export const LISTED_PROJECTS = 5;

/**
 * The projects under the prompt: the one the user opened it from, then the
 * launcher's best. A suggestion or the user's own pick that isn't among them takes
 * the last row that is none of those three, so no other row moves for it.
 */
export function listedProjects<Project extends SuggestedProject>({
	viewedId,
	selectedId,
	suggestedId,
	ranked,
	projects,
}: {
	viewedId: string | null;
	selectedId: string | null;
	suggestedId: string | null;
	ranked: readonly SuggestedProject[];
	projects: readonly Project[];
}): Project[] {
	const known = new Map(projects.map((project) => [project.id, project]));
	const ids = [...new Set([viewedId, ...ranked.map(({ id }) => id)])].filter(
		(id) => id !== null && known.has(id),
	);
	const listed = ids.slice(0, LISTED_PROJECTS);
	const kept = [viewedId, selectedId, suggestedId];
	for (const id of [selectedId, suggestedId]) {
		if (id === null || !known.has(id) || listed.includes(id)) continue;
		if (listed.length < LISTED_PROJECTS) listed.push(id);
		else listed[listed.findLastIndex((row) => !kept.includes(row))] = id;
	}
	return listed.flatMap((id) => (id && known.get(id)) || []);
}

/** The row ⌘1 to ⌘5 picks, or null for any other key. */
export function listedRow(event: {
	code: string;
	metaKey: boolean;
	ctrlKey: boolean;
	altKey: boolean;
	shiftKey: boolean;
}): number | null {
	if (!event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)
		return null;
	const digit = Number(/^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1]);
	return digit <= LISTED_PROJECTS ? digit - 1 : null;
}

/** Which way a plain ↑ or ↓ moves the pick, or null for any other key. */
export function arrowStep(press: PromptPress): -1 | 1 | null {
	if (!isPlainInPrompt(press)) return null;
	return press.key === "ArrowUp" ? -1 : press.key === "ArrowDown" ? 1 : null;
}

/** The row a step goes to, around the ends as in the launcher. `from` is -1 when no row is picked. */
export function steppedRow(from: number, step: -1 | 1, count: number): number {
	if (from < 0) return step > 0 ? 0 : count - 1;
	return (from + step + count) % count;
}

export interface PromptPress {
	key: string;
	/** Shift, Control, Option or Command is down. */
	modified: boolean;
	composing: boolean;
	inPrompt: boolean;
	/** The "/" or "@" menu, which has Tab and the arrows. */
	menuOpen: boolean;
}

export interface TabPress extends PromptPress {
	/** The caret is in a list item, where Tab indents. */
	inList: boolean;
}

function isPlainInPrompt(press: PromptPress): boolean {
	return (
		!press.modified && !press.composing && press.inPrompt && !press.menuOpen
	);
}

/** Whether a key press takes the suggestion. Everywhere else Tab keeps its own use. */
export function takesSuggestion(press: TabPress): boolean {
	return press.key === "Tab" && isPlainInPrompt(press) && !press.inList;
}
