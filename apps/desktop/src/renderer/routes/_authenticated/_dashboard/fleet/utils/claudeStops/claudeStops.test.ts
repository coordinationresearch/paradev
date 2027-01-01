import { expect, mock, spyOn, test } from "bun:test";
import {
	claudeStopOf,
	rememberClaudeStop,
	useClaudeStopsStore,
} from "./claudeStops";

const STOP = { after: 5, at: 7, isLeft: false };
const stopOf = (terminalId: string, lastEventAt: number) =>
	claudeStopOf(useClaudeStopsStore.getState().stops, terminalId, lastEventAt);

test("a stop holds for its own terminal, until the agent's next event", () => {
	rememberClaudeStop("one", STOP);
	rememberClaudeStop("two", { ...STOP, after: 6 });
	expect(stopOf("one", 5)).toEqual(STOP);
	expect(stopOf("one", 6)).toBeUndefined();
	expect(stopOf("three", 5)).toBeUndefined();
});

test("a stop holds when it can't be saved", () => {
	const { persist } = useClaudeStopsStore;
	const { storage } = persist.getOptions();
	const logged = spyOn(console, "error").mockImplementation(() => {});
	persist.setOptions({
		storage: {
			getItem: () => null,
			removeItem: () => {},
			setItem: () => {
				throw new Error("full");
			},
		},
	});
	rememberClaudeStop("full", STOP);
	expect(stopOf("full", 5)).toEqual(STOP);
	persist.setOptions({ storage });
	logged.mockRestore();
});

test("a stop another window saved is kept", () => {
	const { persist } = useClaudeStopsStore;
	const { storage } = persist.getOptions();
	const setItem = mock();
	persist.setOptions({
		storage: {
			getItem: () => ({ state: { stops: [["theirs", STOP]] } }),
			removeItem: () => {},
			setItem,
		},
	});
	rememberClaudeStop("ours", STOP);
	expect(stopOf("theirs", 5)).toEqual(STOP);
	expect(JSON.stringify(setItem.mock.lastCall)).toContain("theirs");
	persist.setOptions({ storage });
});

test("only the newest hundred are kept", () => {
	for (let n = 0; n <= 100; n++) {
		rememberClaudeStop(`t${n}`, { ...STOP, at: 100 + n });
	}
	expect(stopOf("t0", 5)).toBeUndefined();
	expect(stopOf("t100", 5)?.at).toBe(200);
});
