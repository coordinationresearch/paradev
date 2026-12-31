import { afterEach, beforeEach, expect, jest, test } from "bun:test";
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

test("a key that writes nothing hides that terminal's question, and no other", () => {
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

const typedAs = (text: string) => ({ ...SENT, typed: { text, after: 1 } });
const landed = () => store().landed.get("t1");
afterEach(() => jest.useRealTimers());

test("an answer this window typed is there for the chat, with or without a chat open", () => {
	store().setAsks([ask("t1")]);
	const { end } = send("t1");
	expect(landed()).toBeUndefined();
	end(typedAs("Go"));
	expect(store().sending.size).toBe(0);
	expect(landed()).toMatchObject({ text: "Go", after: 1 });
});

test.each([
	["the launcher sent", SENT],
	["may not have arrived", UNCLEAR],
])("one that %s isn't in the chat before the agent's file has it", (_, result) => {
	store().setAsks([ask("t1")]);
	send("t1").end(result);
	expect(landed()).toBeUndefined();
});

test("the next answer takes the last one's place, and keeps its own time there", () => {
	jest.useFakeTimers();
	store().setAsks([ask("t1")]);
	send("t1").end(typedAs("One"));
	jest.advanceTimersByTime(20_000);
	store().setAsks([ask("t1", { id: "next", ask: "Ship the red one?" })]);
	const next = send("t1");
	expect(landed()).toBeUndefined();
	next.end(typedAs("Two"));
	jest.advanceTimersByTime(15_000);
	expect(landed()?.text).toBe("Two");
	jest.advanceTimersByTime(20_000);
	expect(landed()).toBeUndefined();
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

test("⌫ in the terminal closes an open answer and keeps its question", () => {
	store().setAsks([ask("t1")]);
	open();
	store().typed(place("t1"), "\x7f", NOW);
	expect(editing()).toBeUndefined();
	expect(shown("t1")).toBe("question-t1");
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

test("a message the user sends takes the place of an answer that wasn't sent, though nothing is asked", () => {
	store().setAsks([ask("t1"), ask("t2")]);
	send("t1").end(REFUSED);
	send("t2").end(REFUSED);
	store().setAsks([]);
	const answered = store().answering("w1", "t1");
	expect(missed()?.pick).toEqual(TAKES);
	answered();
	expect(missed()).toBeUndefined();
	expect(missed("t2")).toBeDefined();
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

/** Keys the user pressed, what the box showed after each, and seconds since the first. */
type Step = [data: string, box?: string, seconds?: number];
const type = (...steps: Step[]) => {
	for (const [data, box, seconds = 0] of steps) {
		const now = NOW + seconds * 1_000;
		store().typed(place("t1"), data, now);
		if (box !== undefined) store().drew(place("t1"), box, now);
	}
};

test.each<[string, Step[]]>([
	[
		"⌫",
		[
			["n", "n"],
			["o", "no"],
			["\x7f", "n"],
			["\x7f", ""],
		],
	],
	["⌫ held too long", [["n", "n"], ["\x7f", ""], ["\x7f", ""], ["\x7f"]]],
	[
		"⌃U",
		[
			["no", "no"],
			["\x15", ""],
		],
	],
	["⌃U in the kitty protocol", [["no"], ["\x1b[117;5u", ""]]],
	[
		"⌥⌫",
		[
			["no", "no"],
			["\x1b\x7f", ""],
		],
	],
	[
		"⌃C",
		[
			["no", "no"],
			["\x03", ""],
		],
	],
	["⌫ before the letter is drawn", [["n"], ["\x7f", ""]]],
	["⌫ twice before a letter is drawn", [["n"], ["o"], ["\x7f"], ["\x7f", ""]]],
	["⌃U before the last letter is drawn", [["a", "a"], ["b"], ["\x15", ""]]],
	[
		"⌃U on a line that wraps",
		[
			["ship it now", "ship it\n  now"],
			["\x15", ""],
		],
	],
	[
		"⌃U on a numbered line",
		[
			["1. Ship it", "1. Ship it"],
			["\x15", ""],
		],
	],
	[
		"⌫ on an image",
		[
			["\x16", "[Image #1]"],
			["\x7f", "", 10],
		],
	],
	["⌫ after ⌃V with no image", [["\x16"], ["a", "a"], ["\x7f", "", 10]]],
	[
		"⌫, in an agent that hears each key let go,",
		[["n"], ["\x1b[110;1:3u", "n"], ["\x7f"], ["\x1b[127;1:3u", ""]],
	],
	[
		"⌃U on a paste",
		[
			["\x1b[200~one\rtwo\x1b[201~", "one\n  two"],
			["\x15", "", 10],
		],
	],
])("a question the user typed over comes back once %s empties the box", (_name, steps) => {
	store().setAsks([ask("t1")]);
	type(...steps);
	expect(shown("t1")).toBe("question-t1");
	expect(store().drafts.size).toBe(0);
	type(["x"]);
	expect(shown("t1")).toBeUndefined();
});

test.each<[string, Step[]]>([
	[
		"the user sent",
		[
			["no", "no"],
			["\r", ""],
		],
	],
	[
		"the user sent after erasing some",
		[
			["no", "no"],
			["\x7f", "n"],
			["\r", ""],
		],
	],
	[
		"isn't drawn yet",
		[
			["no", ""],
			["\x7f", ""],
		],
	],
	["the user is still typing", [["n", "n"], ["\x15"], ["yes", ""]]],
	[
		"isn't drawn yet after an erase",
		[["n", "n"], ["\x15"], ["yes", "n"], ["\x7f", ""]],
	],
	["isn't drawn yet as the user moves in it", [["no"], ["\x1b[D"], ["\x15", "", 9]]],
	["isn't drawn yet as the user erases a word", [["foo-bar"], ["\x1b\x7f", "", 9]]],
	["starts with a new line", [["\x1b\r"], ["\x7f", "", 9]]],
	[
		"has an image on its way",
		[
			["n", "n"],
			["\x16", "n"],
			["\x7f", "", 9],
		],
	],
	[
		"came after an image still on its way",
		[["\x16"], ["a", "a"], ["\x7f", "", 9]],
	],
	[
		"is a message from before",
		[
			["\x1b[A", "go on"],
			["\x15", ""],
		],
	],
	[
		"was a menu the user left with Escape",
		[
			["\x1b", "1. Yes\n  2. No"],
			["\x1b", ""],
		],
	],
	[
		"is partly erased",
		[
			["no", "no"],
			["\x7f", "n"],
		],
	],
])("a question stays away over text that %s", (_name, steps) => {
	store().setAsks([ask("t1")]);
	type(...steps);
	expect(shown("t1")).toBeUndefined();
});

test("no question shows while files are on their way", () => {
	store().setAsks([ask("t1"), ask("t2")]);
	const ends = [1, 2].map(() => store().attaching(place("t1")));
	expect(shown("t1")).toBeUndefined();
	expect(shown("t2")).toBe("question-t2");
	type(["a", "a"], ["\x7f", ""]);
	expect(shown("t1")).toBeUndefined();
	ends[0]?.();
	expect(shown("t1")).toBeUndefined();
	// Neither got there.
	ends[1]?.();
	expect(shown("t1")).toBe("question-t1");
});

test("files that got there are a draft of the user's", () => {
	store().setAsks([ask("t1")]);
	const end = store().attaching(place("t1"));
	type(["\x16"]);
	end();
	expect(shown("t1")).toBeUndefined();
});

test("a Return while files are on their way answers the question himself", () => {
	store().setAsks([ask("t1")]);
	const end = store().attaching(place("t1"));
	type(["no", "no"], ["\r", ""]);
	store().setAsks([ask("t1", NEXT)]);
	expect(shown("t1")).toBeUndefined();
	end();
	expect(shown("t1")).toBe("next");
	store().setAsks([ask("t1")]);
	expect(shown("t1")).toBeUndefined();
});

test("⌫ in the empty box leaves the question", () => {
	store().setAsks([ask("t1")]);
	type(["\x7f", ""]);
	expect(shown("t1")).toBe("question-t1");
});

test("a question that came over a draft shows as soon as the user erases it", () => {
	type(["x", "x"]);
	store().setAsks([ask("t1")], NOW + 1);
	expect(shown("t1")).toBeUndefined();
	type(["\x7f", ""]);
	expect(shown("t1")).toBe("question-t1");
});

test("a question the user typed over minutes ago comes back when the user erases that", () => {
	store().setAsks([ask("t1")]);
	type(["no", "no"]);
	store().endDrafts(NOW + 5 * MINUTE);
	expect(shown("t1")).toBeUndefined();
	type(["\x15", ""]);
	expect(shown("t1")).toBe("question-t1");
});

test("erasing a draft never brings back a question that was answered", () => {
	store().setAsks([ask("t1")]);
	type(["no", "no"]);
	store().answering("w1", "t1")();
	type(["\x15", ""]);
	expect(shown("t1")).toBeUndefined();
	store().setAsks([ask("t1", NEXT)]);
	send("t1", EDIT).end(UNCLEAR);
	type(["no", "no"], ["\x15", ""]);
	expect(shown("t1")).toBeUndefined();
});

test("a question hides once its agent works again, until Fleet has read what it asks now", () => {
	const SEEN = NOW / 1000;
	store().setAsks([ask("t1", { seenAt: SEEN })]);
	const turned = (isWorking: boolean, seconds: number) =>
		store().turned(place("t1"), { isWorking, at: NOW + seconds * 1000 });
	turned(false, -20);
	expect(shown("t1")).toBe("question-t1");
	turned(true, 30);
	expect(shown("t1")).toBeUndefined();
	expect(store().startSend(place("t1"), TAKES)).toBeNull();
	turned(false, 65);
	expect(shown("t1")).toBeUndefined();
	// The new one may ask the same in the same words.
	store().setAsks([ask("t1", { id: "next", seenAt: SEEN + 90 })]);
	expect(shown("t1")).toBe("next");
});

test("a turn that ended as Fleet read the question leaves it on show, and so does an older launcher", () => {
	store().setAsks([ask("t1", { seenAt: NOW / 1000 }), ask("t2")]);
	for (const terminal of ["t1", "t2"]) {
		store().turned(place(terminal), { isWorking: false, at: NOW + 3_000 });
		expect(shown(terminal)).toBe(`question-${terminal}`);
	}
});
