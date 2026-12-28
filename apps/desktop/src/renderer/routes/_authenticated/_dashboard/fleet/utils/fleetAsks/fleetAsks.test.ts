import { beforeEach, expect, test } from "bun:test";
import type { FleetAsk } from "main/lib/fleet-asks";
import {
	askPlace,
	type FleetPick,
	shownAsk,
	TAKE,
	useFleetAsksStore,
} from "./fleetAsks";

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
const TAKES: FleetPick = {
	n: TAKE,
	set: null,
	text: "Yes, ship it",
	edited: false,
};
const EDIT: FleetPick = {
	n: 2,
	set: "s1",
	text: "Yes, on Monday",
	edited: true,
};
const SENT = { isSent: true } as const;
const REFUSED = { isSent: false, why: "It changed", uncertain: false } as const;
const UNCLEAR = { isSent: false, why: null, uncertain: true } as const;
/** A press there, with the function that ends it. */
const send = (terminal: string, pick = TAKES) => {
	const pressed = store().startSend(place(terminal), pick);
	if (!pressed) throw new Error("Nothing to answer");
	return {
		pressed,
		end: (result: Parameters<ReturnType<typeof store>["endSend"]>[1]) =>
			store().endSend(pressed, result),
	};
};
const missed = (terminal = "t1") => store().missed.get(place(terminal));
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
	store().endDrafts(NOW + MINUTE);
	expect(shown("t1")).toBeUndefined();
	store().endDrafts(NOW + 2 * MINUTE);
	expect(shown("t1")).toBe("question-t1");
});

test.each([
	["more text", "y"],
	["Return", "\r"],
])("%s after a question came over a draft answers it", (_name, data) => {
	store().typed(place("t1"), "x", NOW);
	store().setAsks([ask("t1")], NOW + 1);
	store().typed(place("t1"), data, NOW + 2);
	store().endDrafts(NOW + 5 * MINUTE);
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
	const { end } = send("t1");
	store().setAsks([]);
	end(SENT);
	store().setAsks([ask("t1")]);
	expect(shown("t1")).toBeUndefined();
	store().setAsks([ask("t1", { id: "again" })]);
	expect(shown("t1")).toBe("again");
});

test("a press hides its question at once, and stops a second one", () => {
	store().setAsks([ask("t1"), ask("t2")]);
	const { pressed, end } = send("t1");
	expect(pressed.id).toBe("question-t1");
	expect(shown("t1")).toBeUndefined();
	store().setAsks([ask("t1", { id: "repainted" }), ask("t2")]);
	expect(shown("t1")).toBeUndefined();
	expect(store().startSend(place("t1"), TAKES)).toBeNull();
	expect(store().startSend(place("t2"), TAKES)?.id).toBe("question-t2");
	end(SENT);
	expect(shown("t1")).toBeUndefined();
	expect(store().startSend(place("t1"), TAKES)).toBeNull();
	expect(missed()).toBeUndefined();
});

test("a refused press brings its question back with the reason, to press again", () => {
	store().setAsks([ask("t1")]);
	send("t1").end(REFUSED);
	expect(shown("t1")).toBe("question-t1");
	expect(missed()).toMatchObject({ pick: TAKES, why: "It changed" });
	expect(send("t1").pressed.id).toBe("question-t1");
	expect(missed()).toBeUndefined();
});

test("one that may have arrived keeps its words, and isn't offered again", () => {
	store().setAsks([ask("t1")]);
	send("t1", EDIT).end(UNCLEAR);
	expect(shown("t1")).toBeUndefined();
	expect(missed()).toMatchObject({ pick: EDIT, uncertain: true });
	store().setAsks([ask("t1", { hash: "a2" })]);
	expect(shown("t1")).toBeUndefined();
	store().dismiss(place("t1"));
	expect(missed()).toBeUndefined();
});

test.each([
	["lands", SENT],
	["is refused", REFUSED],
])("an answer that %s late leaves the next question alone", (_name, result) => {
	store().setAsks([ask("t1")]);
	const { end } = send("t1");
	store().setAsks([ask("t1", { id: "next", ask: "And the red one?" })]);
	end(result);
	expect(shown("t1")).toBe("next");
	expect(missed()?.ask.id).toBe(result.isSent ? undefined : "question-t1");
});

test("typing during a send doesn't answer it, so a refusal still says why", () => {
	store().setAsks([ask("t1")]);
	const { end } = send("t1");
	store().typed(place("t1"), "a", NOW);
	store().setAsks([ask("t1", { hash: "a2" })], NOW);
	end(REFUSED);
	store().typed(place("t1"), "n", NOW);
	store().setAsks([ask("t1", { hash: "a3" })], NOW);
	expect(shown("t1")).toBe("question-t1");
	expect(missed()?.why).toBe("It changed");
	// Now the user answered it himself.
	store().typed(place("t1"), "\r", NOW);
	expect(shown("t1")).toBeUndefined();
	expect(missed()).toBeUndefined();
});

test("a Return typed during a send answers the question himself", () => {
	store().setAsks([ask("t1")]);
	const { end } = send("t1");
	store().typed(place("t1"), "no", NOW);
	store().typed(place("t1"), "\r", NOW);
	end(REFUSED);
	expect(shown("t1")).toBeUndefined();
	expect(missed()?.pick).toEqual(TAKES);
});

test("typing after a refusal takes the question and the reason away", () => {
	store().setAsks([ask("t1")]);
	send("t1").end(REFUSED);
	store().typed(place("t1"), "n", NOW);
	expect(shown("t1")).toBeUndefined();
	expect(missed()).toBeUndefined();
});

const open = (terminal = "t1", text = "Yes, and the red one") => {
	const asked = shownAsk(store(), place(terminal));
	if (!asked) throw new Error("No question");
	store().edit({ ask: asked, set: "s1", n: 2, text });
};
const editing = () => store().editing.get(place("t1"));

test("an open answer stays through a repaint and a question that's gone", () => {
	store().setAsks([ask("t1")]);
	open();
	const edit = editing();
	expect(edit).toBeDefined();
	store().setAsks([ask("t1", { id: "repainted", hash: "a2" })]);
	expect(editing()).toBe(edit as NonNullable<typeof edit>);
	store().setAsks([]);
	expect(editing()).toBe(edit as NonNullable<typeof edit>);
	store().endEdit(place("t1"));
	expect(editing()).toBeUndefined();
});

test.each([
	["Yes, on Monday"],
	[""],
])("the user's words %j are there when the user opens the answer again", (text) => {
	store().setAsks([ask("t1")]);
	open();
	store().write(place("t1"), text);
	store().endEdit(place("t1"));
	open();
	expect(editing()?.text).toBe(text);
});

test("sending an edit names the question as the board lists it now", () => {
	store().setAsks([ask("t1")]);
	open();
	store().setAsks([ask("t1", { hash: "a2" })]);
	expect(send("t1", EDIT).pressed.hash).toBe("a2");
	expect(editing()).toBeUndefined();
});

test.each([
	["another question", { id: "next", ask: "And the red one?" }],
	["the same words asked again", { id: "next" }],
])("an edit never goes to %s", (_name, more) => {
	store().setAsks([ask("t1")]);
	open();
	store().setAsks([]);
	store().setAsks([ask("t1", more)]);
	expect(send("t1", EDIT).pressed.id).toBe("question-t1");
});

test("typing in the terminal or answering elsewhere closes an open answer", () => {
	store().setAsks([ask("t1")]);
	open();
	store().typed(place("t1"), "\x1b[A", NOW);
	expect(editing()).toBeUndefined();
	store().setAsks([ask("t1", { id: "next", ask: "And the red one?" })]);
	open();
	store().answering("w1", "t1")();
	expect(editing()).toBeUndefined();
});

test("an answer the app wrote leaves an edit of the next question open", () => {
	store().setAsks([ask("t1")]);
	const answered = store().answering("w1", "t1");
	store().setAsks([ask("t1", { id: "next", ask: "And the red one?" })]);
	open();
	answered();
	expect(editing()?.ask.id).toBe("next");
});

const NEXT = { id: "next", ask: "And the red one?" };

test("typing during a send answers a newer question, not the one on its way", () => {
	store().setAsks([ask("t1")], NOW);
	const { end } = send("t1");
	store().setAsks([ask("t1", NEXT)], NOW);
	store().typed(place("t1"), "n", NOW);
	end(SENT);
	store().setAsks([ask("t1", NEXT)], NOW + 5 * MINUTE);
	expect(shown("t1")).toBeUndefined();
});

test.each([
	["may have been sent", UNCLEAR],
	["was sent", SENT],
])("a question whose answer %s isn't offered again after another one", (_name, result) => {
	store().setAsks([ask("t1")]);
	const { end } = send("t1");
	store().setAsks([ask("t1", NEXT)]);
	end(result);
	expect(shown("t1")).toBe("next");
	store().setAsks([ask("t1")]);
	expect(shown("t1")).toBeUndefined();
	expect(store().startSend(place("t1"), TAKES)).toBeNull();
});

test("the user's words for an answer never show up in another question's", () => {
	store().setAsks([ask("t1")]);
	open();
	store().write(place("t1"), "Not yet");
	store().endEdit(place("t1"));
	store().setAsks([]);
	store().setAsks([ask("t1", NEXT)]);
	open("t1", "Yes, both");
	expect(editing()?.text).toBe("Yes, both");
});

test("one that may have arrived stays until the user answers a new question", () => {
	store().setAsks([ask("t1")]);
	send("t1", EDIT).end(UNCLEAR);
	for (const data of ["\x1b[A", "n", "\r"])
		store().typed(place("t1"), data, NOW);
	store().answering("w1", "t1")();
	expect(missed()?.pick).toEqual(EDIT);
	store().setAsks([ask("t1", NEXT)], NOW);
	store().typed(place("t1"), "n", NOW);
	expect(missed()?.pick).toEqual(EDIT);
	store().typed(place("t1"), "\r", NOW);
	expect(missed()).toBeUndefined();
});
