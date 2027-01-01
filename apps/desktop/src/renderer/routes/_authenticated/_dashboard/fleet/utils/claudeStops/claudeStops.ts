import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Claude reports no event when it's stopped before it wrote anything. */
export interface ClaudeStop {
	/** The agent's last event then. */
	after: number;
	at: number;
	/** Claude's box may still have some of the user's message. */
	isLeft: boolean;
}

/** A terminal closed on another Mac never says so here, so the oldest goes. */
const MOST = 100;

/** By terminal, the newest last. Saved, since the app restarts under a running agent. */
type Stops = readonly (readonly [terminalId: string, stop: ClaudeStop])[];

/** Each terminal's last stop, for the newest terminals. */
function newest(stops: Stops): Stops {
	const sorted = [...stops].sort(([, a], [, b]) => a.at - b.at);
	return [...new Map(sorted)].sort(([, a], [, b]) => a.at - b.at).slice(-MOST);
}

export const useClaudeStopsStore = create<{ stops: Stops }>()(
	persist(() => ({ stops: [] as Stops }), {
		name: "fleet-claude-stops-v1",
		merge: (saved, { stops }) => ({
			stops: newest([
				...((saved as { stops: Stops } | undefined)?.stops ?? []),
				...stops,
			]),
		}),
	}),
);

export function rememberClaudeStop(terminalId: string, stop: ClaudeStop) {
	try {
		// Another window may have saved one since.
		void useClaudeStopsStore.persist.rehydrate();
		useClaudeStopsStore.setState(({ stops }) => ({
			stops: newest([...stops, [terminalId, stop]]),
		}));
	} catch (error) {
		// This window has it by now. Only the save failed.
		console.error("[fleet] saving a Claude stop failed", error);
	}
}

/** The stop that ended this terminal's turn, until its agent reports another event. */
export function claudeStopOf(
	stops: Stops,
	terminalId: string,
	lastEventAt: number,
): ClaudeStop | undefined {
	const stop = stops.find(([id]) => id === terminalId)?.[1];
	return stop?.after === lastEventAt ? stop : undefined;
}

export const useClaudeStop = (terminalId: string, lastEventAt: number) =>
	useClaudeStopsStore(({ stops }) =>
		claudeStopOf(stops, terminalId, lastEventAt),
	);
