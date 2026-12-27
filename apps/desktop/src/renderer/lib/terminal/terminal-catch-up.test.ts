import { expect, jest, test } from "bun:test";
import { type CatchUpPhase, createCatchUp } from "./terminal-catch-up";

const QUIET_MS = 50;
const REPAINT_MS = 20;

function setup() {
	const phases: CatchUpPhase[] = [];
	const parsing: (() => void)[] = [];
	const catchUp = createCatchUp({
		afterParsed: (callback) => parsing.push(callback),
		onPhase: (phase) => phases.push(phase),
		quietMs: QUIET_MS,
		repaintMs: REPAINT_MS,
	});
	const parse = () => {
		for (const callback of parsing.splice(0)) callback();
	};
	return { catchUp, phases, parse };
}

function withFakeTimers(run: () => void) {
	jest.useFakeTimers();
	try {
		run();
	} finally {
		jest.useRealTimers();
	}
}

test("a replay is current once its last byte is parsed", () => {
	const { catchUp, phases, parse } = setup();
	catchUp.attached();
	catchUp.synced("exact", 10);
	catchUp.output(4);
	parse();
	expect(phases).toEqual(["catching-up"]);
	catchUp.output(0);
	expect(phases).toEqual(["catching-up"]);
	parse();
	expect(phases).toEqual(["catching-up", "caught-up"]);
});

test("nothing missed is current at once", () => {
	const { catchUp, phases, parse } = setup();
	catchUp.attached();
	catchUp.synced("exact", 0);
	parse();
	expect(phases.at(-1)).toBe("caught-up");
});

test("a program that never repaints ends the wait after a quiet spell", () =>
	withFakeTimers(() => {
		const { catchUp, phases, parse } = setup();
		catchUp.attached();
		catchUp.synced("reanchor", 0);
		jest.advanceTimersByTime(QUIET_MS - 1);
		parse();
		expect(phases.at(-1)).toBe("catching-up");
		jest.advanceTimersByTime(1);
		parse();
		expect(phases.at(-1)).toBe("caught-up");
	}));

test("a repaint gets its time, and output from before the resize doesn't count", () =>
	withFakeTimers(() => {
		const { catchUp, phases, parse } = setup();
		catchUp.attached();
		catchUp.synced("reanchor", 0);
		catchUp.output(0);
		catchUp.sized();
		jest.advanceTimersByTime(REPAINT_MS);
		parse();
		expect(phases.at(-1)).toBe("catching-up");
		catchUp.output(0);
		parse();
		expect(phases.at(-1)).toBe("caught-up");
	}));

test("a size that comes before synced still starts the repaint's time", () =>
	withFakeTimers(() => {
		const { catchUp, phases, parse } = setup();
		catchUp.attached();
		catchUp.sized();
		catchUp.synced("reanchor", 0);
		catchUp.output(0);
		jest.advanceTimersByTime(REPAINT_MS - 1);
		parse();
		expect(phases.at(-1)).toBe("catching-up");
		jest.advanceTimersByTime(1);
		parse();
		expect(phases.at(-1)).toBe("caught-up");
	}));

test("a host that never says synced counts as current after a quiet spell", () =>
	withFakeTimers(() => {
		const { catchUp, phases, parse } = setup();
		catchUp.attached();
		jest.advanceTimersByTime(QUIET_MS);
		parse();
		expect(phases.at(-1)).toBe("caught-up");
	}));

test("a drop goes back to waiting, and a late parse can't end it", () =>
	withFakeTimers(() => {
		const { catchUp, phases, parse } = setup();
		catchUp.attached();
		catchUp.synced("exact", 0);
		catchUp.closed();
		parse();
		jest.advanceTimersByTime(QUIET_MS * 2);
		parse();
		expect(phases.at(-1)).toBe("waiting");
	}));
