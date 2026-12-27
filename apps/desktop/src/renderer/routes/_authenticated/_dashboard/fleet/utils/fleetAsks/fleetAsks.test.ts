import { beforeEach, expect, test } from "bun:test";
import type { FleetAsk } from "main/lib/fleet-asks";
import { askPlace, shownAsk, useFleetAsksStore } from "./fleetAsks";

const NOW = 1_800_000_000_000;
const MINUTE = 60_000;
const ask = (terminal: string, more: Partial<FleetAsk> = {}): FleetAsk => ({
	hostId: "h1",
	workspace: "w1",
	terminal,
	id: `question-${terminal}`,
	hash: "a1",
	ask: "Ship the blue icon?",
	recommendation: "Yes, ship it",
	...more,
});
const place = (terminal: string) => askPlace("h1", "w1", terminal);
const store = () => useFleetAsksStore.getState();
const shown = (terminal: string) => shownAsk(store(), place(terminal))?.id;

beforeEach(() =>
	useFleetAsksStore.setState(useFleetAsksStore.getInitialState(), true),
);

test("a question shows only on its own host, workspace and terminal", () => {
	store().setAsks([ask("t1")]);
	expect(shown("t1")).toBe("question-t1");
	expect(shown("t2")).toBeUndefined();
	expect(shownAsk(store(), askPlace("h2", "w1", "t1"))).toBeNull();
	expect(shownAsk(store(), askPlace("h1", "w2", "t1"))).toBeNull();
	expect(shownAsk(store(), null)).toBeNull();
});

test("typing hides that terminal's question for good, and no other", () => {
	store().setAsks([ask("t1"), ask("t2")]);
	store().typed(place("t1"), "\x1b[A", NOW);
	store().setAsks([ask("t1", { hash: "a2" }), ask("t2")], NOW);
	expect(shown("t1")).toBeUndefined();
	expect(shown("t2")).toBe("question-t2");
	store().setAsks([], NOW);
	store().setAsks([ask("t1")], NOW);
	expect(shown("t1")).toBeUndefined();
	store().setAsks([ask("t1", { id: "next" })], NOW);
	expect(shown("t1")).toBe("next");
});

test("a repainted question's new id doesn't bring its strip back", () => {
	store().setAsks([ask("t1")]);
	store().typed(place("t1"), "\x1b[A", NOW);
	store().setAsks([ask("t1", { id: "repainted" })], NOW);
	expect(shown("t1")).toBeUndefined();
	// Asked again later, in the same words.
	store().setAsks([], NOW);
	store().setAsks([ask("t1", { id: "again" })], NOW);
	expect(shown("t1")).toBe("again");
});

test.each([
	["text", "yes"],
	["a paste with a line break", "\x1b[200~one\rtwo\x1b[201~"],
	["an attached image", "\x16"],
	["a new line", "\x1b\r"],
])("a draft of %s keeps a new question's strip away", (_name, data) => {
	store().typed(place("t1"), data, NOW);
	store().setAsks([ask("t1"), ask("t2")], NOW + MINUTE);
	expect(shown("t1")).toBeUndefined();
	expect(shown("t2")).toBe("question-t2");
});

test.each([
	["sent", ["yes", "\r"], NOW],
	["minutes old", ["yes"], NOW + 2 * MINUTE],
	["only keys that write nothing", ["\x1b[A", "\x1b[Z", "\x1bOB", "\x7f"], NOW],
])("a draft that was %s doesn't", (_name, keys, now) => {
	for (const data of keys) store().typed(place("t1"), data, NOW);
	store().setAsks([ask("t1")], now);
	expect(shown("t1")).toBe("question-t1");
});

test("a question that came over a draft shows once the draft is old", () => {
	store().typed(place("t1"), "x", NOW);
	store().setAsks([ask("t1")], NOW + 1);
	store().typed(place("t1"), "\x7f", NOW + 2);
	store().endWaits(NOW + MINUTE);
	expect(shown("t1")).toBeUndefined();
	store().endWaits(NOW + 2 * MINUTE);
	expect(shown("t1")).toBe("question-t1");
});

test.each([
	["more text", "y"],
	["Return", "\r"],
])("%s after a question came over a draft answers it", (_name, data) => {
	store().typed(place("t1"), "x", NOW);
	store().setAsks([ask("t1")], NOW + 1);
	store().typed(place("t1"), data, NOW + 2);
	store().endWaits(NOW + 5 * MINUTE);
	expect(shown("t1")).toBeUndefined();
});

test("what the app writes to a terminal hides its question", () => {
	store().setAsks([ask("t1"), ask("t2")]);
	const answered = store().answering("w1", "t1");
	expect(shown("t1")).toBe("question-t1");
	answered();
	expect(shown("t1")).toBeUndefined();
	expect(shown("t2")).toBe("question-t2");
});

test("an answer the app wrote leaves a question that came meanwhile", () => {
	store().setAsks([ask("t1")]);
	const answered = store().answering("w1", "t1");
	store().setAsks([ask("t1", { id: "next", ask: "And the red one?" })]);
	answered();
	expect(shown("t1")).toBe("next");
});

test("the same words asked again after a Take show again", () => {
	store().setAsks([ask("t1")]);
	const pressed = store().startSend(place("t1"));
	store().setAsks([]);
	if (pressed) store().endSend(pressed, true);
	store().setAsks([ask("t1")]);
	expect(shown("t1")).toBeUndefined();
	store().setAsks([ask("t1", { id: "again" })]);
	expect(shown("t1")).toBe("again");
});

test("one press at a time in a terminal, even when its id changes", () => {
	store().setAsks([ask("t1"), ask("t2")]);
	const pressed = store().startSend(place("t1"));
	expect(pressed?.id).toBe("question-t1");
	store().setAsks([ask("t1", { id: "repainted" }), ask("t2")]);
	expect(store().startSend(place("t1"))).toBeNull();
	expect(store().startSend(place("t2"))?.id).toBe("question-t2");
	if (pressed) store().endSend(pressed, true);
	expect(shown("t1")).toBeUndefined();
	expect(store().startSend(place("t1"))).toBeNull();
});

test("a refused press can be tried again", () => {
	store().setAsks([ask("t1")]);
	const pressed = store().startSend(place("t1"));
	if (pressed) store().endSend(pressed, false);
	expect(store().startSend(place("t1"))?.id).toBe("question-t1");
});

test("an answer that lands late leaves the next question alone", () => {
	store().setAsks([ask("t1")]);
	const pressed = store().startSend(place("t1"));
	store().setAsks([ask("t1", { id: "next", ask: "And the red one?" })]);
	if (pressed) store().endSend(pressed, true);
	expect(shown("t1")).toBe("next");
});
