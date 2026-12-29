/** Longer than the host's own fallback repaint, which comes at about 2.06 s. */
export const QUIET_MEANS_DONE_MS = 2_500;

/** A repaint comes in pieces, and nothing marks its end. */
export const REPAINT_TAKES_MS = 500;

export type CatchUpPhase = "waiting" | "catching-up" | "caught-up";

export interface CatchUpTiming {
	quietMs?: number;
	repaintMs?: number;
}

export interface CatchUp {
	attached(): void;
	synced(mode: "exact" | "tail" | "reanchor", replayBytes: number): void;
	/** The host took this window's size, which makes the program repaint. */
	sized(): void;
	/** Output reached the terminal, with this much replay still to come. */
	output(replayBytesLeft: number): void;
	closed(): void;
	/** The session is over, so nothing more will come. */
	finish(): void;
	dispose(): void;
}

/**
 * Fleet: says how long a terminal that opened on its saved copy is called one.
 * After a replay, until the replayed bytes are parsed. A reanchor sends no old
 * bytes, so until the program had time to repaint and printed something, or a
 * limit. A host too old to say `synced` gets the limit. It says nothing on
 * whether the screen is the live one: `_screenProven` does.
 */
export function createCatchUp({
	afterParsed,
	onPhase,
	quietMs = QUIET_MEANS_DONE_MS,
	repaintMs = REPAINT_TAKES_MS,
}: {
	/** Runs the callback once everything received so far is on the screen. */
	afterParsed: (callback: () => void) => void;
	onPhase: (phase: CatchUpPhase) => void;
} & CatchUpTiming): CatchUp {
	let awaiting: "nothing" | "replay" | "repaint" = "nothing";
	let connection = 0;
	let isSized = false;
	let hasOutput = false;
	let hadTime = false;
	let limit: ReturnType<typeof setTimeout> | null = null;
	let repaint: ReturnType<typeof setTimeout> | null = null;
	let over = false;

	const stopTimers = () => {
		if (limit !== null) clearTimeout(limit);
		if (repaint !== null) clearTimeout(repaint);
		limit = null;
		repaint = null;
	};
	const finish = () => {
		if (over) return;
		over = true;
		stopTimers();
		onPhase("caught-up");
	};
	const finishOnceParsed = () => {
		awaiting = "nothing";
		stopTimers();
		const from = connection;
		afterParsed(() => {
			if (from === connection) finish();
		});
	};
	const startLimit = () => {
		stopTimers();
		limit = setTimeout(finishOnceParsed, quietMs);
	};
	const startRepaint = () => {
		if (awaiting !== "repaint" || !isSized || repaint !== null) return;
		repaint = setTimeout(() => {
			hadTime = true;
			if (hasOutput) finishOnceParsed();
		}, repaintMs);
	};

	return {
		attached() {
			if (over) return;
			connection++;
			awaiting = "nothing";
			isSized = false;
			hasOutput = false;
			hadTime = false;
			onPhase("catching-up");
			startLimit();
		},
		synced(mode, replayBytes) {
			if (over) return;
			if (mode === "reanchor") {
				awaiting = "repaint";
				startLimit();
				startRepaint();
			} else if (replayBytes > 0) {
				awaiting = "replay";
				stopTimers();
			} else {
				finishOnceParsed();
			}
		},
		sized() {
			if (over) return;
			isSized = true;
			startRepaint();
		},
		output(replayBytesLeft) {
			if (over) return;
			if (awaiting === "repaint" && isSized) {
				hasOutput = true;
				if (hadTime) finishOnceParsed();
			} else if (awaiting === "replay" && replayBytesLeft === 0) {
				finishOnceParsed();
			}
		},
		closed() {
			if (over) return;
			connection++;
			awaiting = "nothing";
			stopTimers();
			onPhase("waiting");
		},
		finish,
		dispose() {
			over = true;
			stopTimers();
		},
	};
}
