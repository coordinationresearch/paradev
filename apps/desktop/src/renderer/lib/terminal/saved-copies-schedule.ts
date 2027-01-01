/** A live terminal whose contents are newer than its saved copy. */
export interface UnsavedTerminal {
	isShown: boolean;
	/** Printed something since its last save; otherwise only its age is old. */
	isChanged: boolean;
	/** Everything received is parsed, so the copy knows its position. */
	isIdle: boolean;
	/** Both by the wall clock; 0 when never saved. */
	savedAt: number;
	typedAt: number;
	/** Higher is more recent. */
	usedAt: number;
	/** What is on screen now, so only while idle. */
	save: () => void;
	/** Once everything received is parsed. It keeps the last copy if that never comes. */
	saveOnceParsed: () => Promise<void>;
}

const TICK_MS = 5_000;
const SAVE_EVERY_MS = 60_000;
const TYPING_MS = 2_000;
const CLOSE_LIMIT_MS = 300;

/** At most one save a tick, so a crash costs little and typing costs nothing. */
export function saveOne(unsaved: UnsavedTerminal[], now: number): void {
	if (unsaved.some(({ typedAt }) => now - typedAt < TYPING_MS)) return;
	const [next] = unsaved
		.filter(
			({ isChanged, isIdle, savedAt }) =>
				isChanged && isIdle && now - savedAt >= SAVE_EVERY_MS,
		)
		.sort((a, b) => a.savedAt - b.savedAt);
	next?.save();
}

/** The user turned to another app: what's on screen is what the user'll look for next. */
export function saveShown(unsaved: UnsavedTerminal[], now: number): void {
	for (const { isShown, isChanged, savedAt, saveOnceParsed } of unsaved) {
		if (isShown && (isChanged || now - savedAt >= SAVE_EVERY_MS)) {
			void saveOnceParsed();
		}
	}
}

/** Shown panes first, then the latest used. */
function lastFirst(unsaved: UnsavedTerminal[]): UnsavedTerminal[] {
	return [...unsaved].sort(
		(a, b) => Number(b.isShown) - Number(a.isShown) || b.usedAt - a.usedAt,
	);
}

const now = () => performance.now();

function saveIdle(
	unsaved: UnsavedTerminal[],
	end: number,
	clock: () => number,
) {
	for (const { isIdle, save } of lastFirst(unsaved)) {
		if (!isIdle) continue;
		if (clock() >= end) return;
		save();
	}
}

/** The window is closing and nothing more gets parsed, so a busy pane keeps its last copy. */
export function saveAllNow(unsaved: UnsavedTerminal[], clock = now): void {
	saveIdle(unsaved, clock() + CLOSE_LIMIT_MS, clock);
}

/** The app is about to quit, and main waits a moment. Busy panes share what the idle ones leave. */
export async function saveAll(
	unsaved: UnsavedTerminal[],
	clock = now,
	wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms)),
): Promise<void> {
	const end = clock() + CLOSE_LIMIT_MS;
	saveIdle(unsaved, end, clock);
	const left = end - clock();
	const busy = lastFirst(unsaved).filter(({ isIdle }) => !isIdle);
	if (left <= 0 || busy.length === 0) return;
	await Promise.race([
		Promise.allSettled(busy.map(({ saveOnceParsed }) => saveOnceParsed())),
		wait(left),
	]);
}

/** Fleet: saves copies while the window is open and as it closes. */
export function scheduleSavedCopies(
	list: () => UnsavedTerminal[],
	{
		onQuit,
		writeNow,
	}: {
		onQuit: (saveNow: () => Promise<void>) => void;
		/** Hands main every copy it doesn't have yet, before returning. */
		writeNow: () => void;
	},
): void {
	setInterval(() => saveOne(list(), Date.now()), TICK_MS);
	window.addEventListener("blur", () => saveShown(list(), Date.now()));
	window.addEventListener("pagehide", () => {
		saveAllNow(list());
		writeNow();
	});
	onQuit(() => saveAll(list()));
}
