import {
	afterAll,
	afterEach,
	beforeEach,
	describe,
	expect,
	mock,
	spyOn,
	test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { Terminal } from "@xterm/xterm";
import type { FleetAction, FleetWords } from "main/lib/fleet-actions";
import { useRef, useState } from "react";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { act, cleanup, fireEvent, render } = await import(
	"@testing-library/react"
);
const { StoryElectronTrpcProvider } = await import(
	"renderer/lib/storybook/StoryElectronTrpcProvider"
);
const { useFleetActionsStore } = await import("../../../../utils/fleetActions");
const { askPlace, useFleetAsksStore } = await import(
	"../../../../utils/fleetAsks"
);
const { usePromptsStore } = await import("../../../../utils/prompts");
const { useWaitingMessagesStore } = await import(
	"../../../../utils/waitingMessages"
);
const { FleetSuggestionStrip } = await import("../../../FleetSuggestionStrip");

const MAYA: FleetAction = {
	hostId: "h1",
	workspaceId: "w1",
	id: "7",
	label: "Send the reply to Maya",
	terminal: "t1",
};
const NOTES = { ...MAYA, id: "8", label: "Read the notes" };
const HASH = "a".repeat(64);
const OTHER_HASH = "b".repeat(64);
const EXACT = ["  Hi Maya,\n\nsee you at six 🙂 ", "Bring the <b>blue</b> one"];
const WORDS: FleetWords = {
	hostId: "h1",
	workspaceId: "w1",
	id: "7",
	at: 100,
	state: "ready",
	person: "Maya",
	network: "Signal",
	words: EXACT,
	files: [],
	sha256: HASH,
	canSend: true,
	note: "",
};

const focus = mock();
const none = () => ({ dispose: () => {} });
type Input = Set<(data: string) => void>;
const RULE = "─".repeat(60);
const EMPTY_BOX = [RULE, "❯ ", RULE, "  ⏵⏵ bypass permissions on"];
function fakeTerminal() {
	let screen: string[] = [];
	const element = document.createElement("div");
	element.innerHTML = '<div class="xterm-screen"></div>';
	const user: Input = new Set();
	const data: Input = new Set();
	const on = (listeners: Input) => (listener: (data: string) => void) => {
		listeners.add(listener);
		return { dispose: () => listeners.delete(listener) };
	};
	return {
		type(text: string) {
			for (const listener of [...user, ...data]) listener(text);
		},
		/** The agent's screen, before the strip reads it. */
		screen(rows: string[]) {
			screen = rows;
		},
		terminal: {
			focus,
			element,
			cols: 80,
			rows: 24,
			options: { theme: {} },
			buffer: {
				active: {
					viewportY: 0,
					baseY: 0,
					getLine: (row: number) => ({
						translateToString: () => screen[row] ?? "",
					}),
				},
			},
			onRender: none,
			onScroll: none,
			onWriteParsed: none,
			onResize: none,
			onData: on(data),
			_core: { coreService: { onUserInput: on(user) } },
		} as unknown as Terminal,
	};
}
const terminals = { t1: fakeTerminal(), t2: fakeTerminal() };
type PaneId = keyof typeof terminals;
/** What the user types, as the terminal sends it on. */
const type = (data: string, id: PaneId = "t1") =>
	act(() => terminals[id].type(data));

const typed = mock((_key: string) => {});
function Pane({ id, isCovered }: { id: PaneId; isCovered?: boolean }) {
	const surface = useRef<HTMLDivElement>(null);
	const [pillSlot, setPillSlot] = useState<HTMLElement | null>(null);
	const field = useRef<HTMLTextAreaElement>(null);
	return (
		<div data-testid={id}>
			<div data-pane="">
				<div ref={surface} className="xterm">
					<textarea aria-label={id} onKeyDown={({ key }) => typed(key)} />
				</div>
			</div>
			<div ref={setPillSlot} />
			<FleetSuggestionStrip
				hostId="h1"
				workspaceId="w1"
				terminalId={id}
				terminal={terminals[id].terminal}
				surfaceRef={surface}
				fieldRef={field}
				typeAnswer={async () => null}
				isCovered={isCovered}
				pillSlot={pillSlot}
			/>
		</div>
	);
}

let time: number;
let asked: { op: string; words?: string }[];
let answer: () => unknown;
const now = spyOn(performance, "now");
const frame = spyOn(globalThis, "requestAnimationFrame");
const LOGS = ["log", "info", "warn", "error", "debug"] as const;
const logs = LOGS.map((name) => spyOn(console, name));

const resetStores = () => {
	useFleetActionsStore.setState(useFleetActionsStore.getInitialState(), true);
	useFleetAsksStore.setState(useFleetAsksStore.getInitialState(), true);
	usePromptsStore.setState(usePromptsStore.getInitialState(), true);
	useWaitingMessagesStore.setState({ messages: {} });
};
beforeEach(() => {
	resetStores();
	for (const { screen } of Object.values(terminals)) screen([]);
	// Later than anything the test before this one had on screen.
	time = (time ?? 0) + 100_000;
	now.mockImplementation(() => time);
	frame.mockImplementation((draw) => {
		draw(time);
		return 0;
	});
	asked = [];
	answer = () => ({ op: "open-send", result: "sent" });
	focus.mockReset();
	typed.mockReset();
	for (const log of logs) log.mockClear();
	HTMLElement.prototype.animate = mock();
});
afterEach(() => {
	const said = JSON.stringify(logs.flatMap((log) => log.mock.calls));
	for (const text of ["see you at six", "blue", "Maya"]) {
		expect(said).not.toContain(text);
		expect(JSON.stringify(asked)).not.toContain(text);
	}
	cleanup();
	Reflect.deleteProperty(HTMLElement.prototype, "clientHeight");
	resetStores();
});
afterAll(async () => {
	now.mockRestore();
	frame.mockRestore();
	for (const log of logs) log.mockRestore();
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

function panes(...ids: PaneId[]) {
	const shown = ids.length > 0 ? ids : (["t1"] as const);
	const app = (isCovered = false) => (
		<StoryElectronTrpcProvider
			answers={{
				"window.askFleetLaunch": (input) => {
					asked.push(input as (typeof asked)[number]);
					return answer();
				},
			}}
		>
			{shown.map((id) => (
				<Pane key={id} id={id} isCovered={isCovered} />
			))}
		</StoryElectronTrpcProvider>
	);
	const view = render(app());
	// The user sent the user's last prompt, so nothing is in it.
	for (const id of shown) type("\r", id);
	const find = (selector: string) =>
		view.container.querySelector<HTMLElement>(selector);
	return {
		find,
		view: () => find("[data-fleet-words]"),
		messages: () =>
			[...view.container.querySelectorAll("[data-fleet-message]")].map(
				(message) => message.textContent,
			),
		send: () => find("[data-fleet-send-words]"),
		memo: () => find("[data-fleet-words-app]") as HTMLElement,
		row: () => find("[data-fleet-action]") as HTMLElement,
		answers: () =>
			view.container.querySelectorAll("[data-fleet-suggestion]").length,
		field: (id = "t1") => view.getByLabelText(id),
		cover: (isCovered = true) => view.rerender(app(isCovered)),
	};
}

const board = (...items: FleetAction[]) =>
	act(() => useFleetActionsStore.getState().setActions(items));
const show = (rest: Partial<FleetWords> | null = {}) =>
	act(() =>
		useFleetActionsStore.getState().setFile(rest && { ...WORDS, ...rest }),
	);
const ask = () =>
	act(() =>
		useFleetAsksStore.getState().setAsks([
			{
				hostId: "h1",
				workspace: "w1",
				terminal: "t1",
				id: "question",
				hash: "a1",
				ask: "Ship the blue icon?",
				recommendation: "Yes",
				suggestions: {
					set: "s1",
					items: [{ n: 1, text: "Not yet", sends: true }],
				},
			},
		]),
	);
const settle = () => act(() => new Promise((done) => setTimeout(done, 5)));
const KEYS = { key: "Enter", code: "Enter", altKey: true };
/** ⌥↩ in a terminal, and whether the terminal got it. */
const press = async (field: Element, more = {}) => {
	const isTyped = fireEvent.keyDown(field, { ...KEYS, ...more });
	fireEvent.keyUp(field, KEYS);
	await settle();
	return isTyped;
};
/** A whole click, or a Return on the button with a `detail` of 0. */
const click = async (element: Element, detail = 1) => {
	if (detail > 0) fireEvent.mouseDown(element, { detail });
	else fireEvent.keyDown(element, { key: "Enter", code: "Enter" });
	fireEvent.click(element, { detail });
	if (detail === 0) fireEvent.keyUp(element, { key: "Enter", code: "Enter" });
	await settle();
};
const sends = () => asked.filter(({ op }) => op === "open-send");
const read = () => {
	time += 500;
};

test("the view draws exactly the file's words, each message on its own", () => {
	const at = panes();
	board(MAYA);
	show({ files: ["plan.pdf"] });
	expect(at.messages()).toEqual(EXACT);
	expect(at.view()?.textContent).toContain("To MayaSignal");
	expect(at.view()?.textContent).toContain("plan.pdf");
	expect(at.view()?.querySelector("b")).toBeNull();
	expect(at.view()?.classList.contains("ph-no-capture")).toBe(true);
	for (const button of at.view()?.querySelectorAll("button") ?? []) {
		expect(button.textContent).toMatch(/^(⌥↩\uFE0EYes, send|⌃⌥OOpen in app)$/);
	}
	show(null);
	expect(at.view()).toBeNull();
});

test("one press sends the words on screen, by their hash", async () => {
	const at = panes();
	board(MAYA);
	show();
	read();
	const { promise, resolve } = Promise.withResolvers<unknown>();
	answer = () => promise;
	expect(await press(at.field())).toBe(false);
	expect(at.view()?.dataset.fleetWords).toBe("sending");
	expect(at.send()).toBeNull();
	expect(await press(at.field())).toBe(false);
	expect(asked).toEqual([
		{
			op: "open-send",
			hostId: "h1",
			workspace: "w1",
			id: "7",
			words: HASH,
		} as never,
	]);
	resolve({ op: "open-send", result: "sent" });
	await settle();
	expect(at.view()?.textContent).toContain("Sent");
	// The board has it done before the launcher takes the words away.
	board({ ...MAYA, isDone: true });
	expect(at.view()?.textContent).toContain("Sent");
	show({ state: "sent", canSend: false, at: 101 });
	board();
	expect(at.view()?.textContent).toContain("Sent");
	show(null);
	expect(at.view()).toBeNull();
	expect(at.row()).toBeNull();
});

test("⌥↩ before 500 ms sends nothing, and neither does a click or a Return on the button", async () => {
	const at = panes();
	board(MAYA);
	show();
	time += 499;
	expect(await press(at.field())).toBe(false);
	await click(at.send() as Element);
	await click(at.send() as Element, 0);
	expect(asked).toEqual([]);
	time += 1;
	await click(at.send() as Element);
	expect(sends()).toHaveLength(1);
});

test("words no frame has drawn yet aren't read", async () => {
	const draws: FrameRequestCallback[] = [];
	frame.mockImplementation((draw) => draws.push(draw));
	const at = panes();
	board(MAYA);
	show();
	time += 5_000;
	await press(at.field());
	expect(asked).toEqual([]);
	for (const draw of draws) draw(time);
	await press(at.field());
	expect(asked).toEqual([]);
	read();
	await press(at.field());
	expect(sends()).toHaveLength(1);
});

test("coming back to the window starts the 500 ms again", async () => {
	const at = panes();
	board(MAYA);
	show();
	read();
	fireEvent.focus(window);
	await press(at.field());
	expect(asked).toEqual([]);
	read();
	await press(at.field());
	expect(sends()).toHaveLength(1);
});

test("⌥↩ takes no recommendation while words show, nor for 500 ms after", async () => {
	const at = panes();
	board(MAYA);
	ask();
	expect(at.answers()).toBe(1);
	show();
	expect(at.answers()).toBe(0);
	expect(await press(at.field())).toBe(false);
	// The hidden answer's key does nothing either.
	expect(
		fireEvent.keyDown(at.field(), { key: "¡", code: "Digit1", altKey: true }),
	).toBe(false);
	show(null);
	expect(at.answers()).toBe(1);
	time += 499;
	expect(await press(at.field())).toBe(false);
	expect(asked).toEqual([]);
	time += 1;
	expect(await press(at.field())).toBe(false);
	expect(asked).toEqual([expect.objectContaining({ op: "answer" })]);
});

test("⌥↩ in another terminal of the workspace sends nothing", async () => {
	const at = panes("t1", "t2");
	board(MAYA);
	show();
	read();
	expect(await press(at.field("t2"))).toBe(false);
	expect(asked).toEqual([]);
	await press(at.field("t1"));
	expect(sends()).toHaveLength(1);
});

test("a held key never sends", async () => {
	const at = panes();
	board(MAYA);
	show();
	read();
	for (let n = 0; n < 3; n++) await press(at.field(), { repeat: true });
	const button = at.send() as HTMLElement;
	button.focus();
	expect(
		fireEvent.keyDown(button, { key: "Enter", code: "Enter", repeat: true }),
	).toBe(false);
	await settle();
	expect(asked).toEqual([]);
});

test("a Space held on the button from before 500 ms sends nothing as the user lets go", async () => {
	const at = panes();
	board(MAYA);
	show();
	const button = at.send() as HTMLElement;
	const space = { key: " ", code: "Space" };
	const letGo = async () => {
		fireEvent.keyUp(button, space);
		fireEvent.click(button, { detail: 0 });
		await settle();
	};
	time += 300;
	fireEvent.keyDown(button, space);
	read();
	await letGo();
	expect(asked).toEqual([]);
	// One held since before the button had the focus only repeats here.
	expect(fireEvent.keyDown(button, { ...space, repeat: true })).toBe(false);
	await letGo();
	expect(asked).toEqual([]);
	fireEvent.keyDown(button, space);
	await letGo();
	expect(sends()).toHaveLength(1);
});

test("a click that began before 500 ms, or on another button, sends nothing", async () => {
	const at = panes();
	board(MAYA);
	show();
	const button = at.send() as HTMLElement;
	const letGo = async () => {
		fireEvent.click(button, { detail: 1 });
		await settle();
	};
	time += 300;
	fireEvent.mouseDown(button, { detail: 1 });
	read();
	await letGo();
	fireEvent.mouseDown(at.memo(), { detail: 1 });
	await letGo();
	expect(asked).toEqual([]);
	fireEvent.mouseDown(button, { detail: 1 });
	await letGo();
	expect(sends()).toHaveLength(1);
});

test("changed words need a new press after 500 ms of their own", async () => {
	const at = panes();
	board(MAYA);
	show();
	read();
	answer = () => ({ op: "open-send", result: "changed" });
	await press(at.field());
	expect(sends()).toHaveLength(1);
	expect(at.send()).toBeNull();
	show({
		state: "changed",
		words: ["See you at seven"],
		sha256: OTHER_HASH,
		at: 101,
	});
	expect(at.view()?.textContent).toContain("The words changed");
	expect(at.messages()).toEqual(["See you at seven"]);
	await press(at.field());
	expect(sends()).toHaveLength(1);
	read();
	answer = () => ({ op: "open-send", result: "sent" });
	await press(at.field());
	expect(sends().map(({ words }) => words)).toEqual([HASH, OTHER_HASH]);
});

test("a click that began on other words sends nothing", async () => {
	const at = panes();
	board(MAYA);
	show();
	read();
	fireEvent.mouseDown(at.send() as HTMLElement, { detail: 1 });
	show({ state: "changed", sha256: OTHER_HASH, at: 101 });
	read();
	fireEvent.click(at.send() as HTMLElement, { detail: 1 });
	await settle();
	expect(asked).toEqual([]);
});

test.each([
	["a call that broke", () => Promise.reject(new Error("gone"))],
	["the launcher", () => ({ op: "open-send", result: "unsure" })],
])("words that may have gone can't be sent again: %s", async (_, reply) => {
	const at = panes();
	board(MAYA);
	show();
	read();
	answer = reply;
	await press(at.field());
	expect(at.view()?.textContent).toContain("May have gone. Check the app.");
	expect(at.send()).toBeNull();
	read();
	await press(at.field());
	// Not even once the same words show anew.
	show(null);
	show({ at: 200 });
	read();
	await press(at.field());
	expect(at.send()).toBeNull();
	expect(sends()).toHaveLength(1);
});

test("an unsure send that the launcher later reads anew shows its note, and no yes", async () => {
	const at = panes();
	board(MAYA);
	show();
	read();
	answer = () => ({ op: "open-send", result: "unsure" });
	await press(at.field());
	show({ canSend: false, note: "It went before.", at: 101 });
	read();
	expect(at.view()?.dataset.fleetWords).toBe("ready");
	expect(at.view()?.textContent).toContain("It went before.");
	expect(at.send()).toBeNull();
	await press(at.field());
	expect(sends()).toHaveLength(1);
});

test("a refusal that sent nothing takes a new press after 500 ms of its own", async () => {
	const at = panes();
	board(MAYA);
	show();
	read();
	answer = () => ({ op: "open-send", result: "sending" });
	await press(at.field());
	expect(at.view()?.dataset.fleetWords).toBe("sending");
	show({ state: "refused", note: "The app didn't answer.", at: 101 });
	expect(at.view()?.textContent).toContain("The app didn't answer.");
	await press(at.field());
	expect(sends()).toHaveLength(1);
	read();
	await press(at.field());
	expect(sends().map(({ words }) => words)).toEqual([HASH, HASH]);
});

test("a press the launcher refused sends no more until a newer file allows it", async () => {
	const at = panes();
	board(MAYA);
	show();
	read();
	answer = () => ({ op: "open-send", result: "refused" });
	await press(at.field());
	expect(at.view()?.textContent).toContain("It wasn't sent");
	expect(at.send()).toBeNull();
	read();
	await press(at.field());
	expect(sends()).toHaveLength(1);
	show({ at: 101 });
	read();
	answer = () => ({ op: "open-send", result: "sent" });
	await press(at.field());
	expect(sends()).toHaveLength(2);
});

test("a refusal that is written before the launcher's answer comes back still shows", async () => {
	const at = panes();
	board(MAYA);
	show();
	read();
	const { promise, resolve } = Promise.withResolvers<unknown>();
	answer = () => promise;
	await press(at.field());
	show({ state: "refused", canSend: false, note: "Send it there.", at: 101 });
	resolve({ op: "open-send", result: "sending" });
	await settle();
	expect(at.view()?.dataset.fleetWords).toBe("refused");
	expect(at.view()?.textContent).toContain("Send it there.");
	expect(at.send()).toBeNull();
});

test.each([
	"loading",
	"ready",
	"sending",
	"sent",
	"changed",
	"refused",
	"unsure",
	"error",
] as const)("the launcher's note shows while %s", (state) => {
	const at = panes();
	board(MAYA);
	show({ state, canSend: false, note: "A note from the app." });
	expect(at.view()?.textContent).toContain("A note from the app.");
	expect(at.send()).toBeNull();
});

test("the launcher's own unsure has no send", async () => {
	const at = panes();
	board(MAYA);
	show({ state: "unsure", canSend: false });
	read();
	expect(await press(at.field())).toBe(false);
	expect(at.send()).toBeNull();
	expect(at.view()?.textContent).toContain("May have gone. Check the app.");
	expect(asked).toEqual([]);
});

test("a launcher that never took the press says so, and the user can press again", async () => {
	const at = panes();
	board(MAYA);
	show();
	read();
	answer = () => null;
	await press(at.field());
	expect(at.view()?.textContent).toContain("The launcher didn't answer");
	read();
	answer = () => ({ op: "open-send", result: "sent" });
	await press(at.field());
	expect(sends()).toHaveLength(2);
	expect(at.view()?.textContent).toContain("Sent");
});

test.each([
	["loading", { words: [], sha256: "", canSend: false }, "Getting the message"],
	["refused", { canSend: false, note: "Maya wrote since" }, "Maya wrote since"],
	["error", { canSend: false, note: "The app is closed" }, "The app is closed"],
	["ready", { canSend: false, note: "The app sends this one" }, "The app sends this"],
	["sending", { canSend: false }, "Sending"],
] as const)("%s says why there is nothing to send", async (state, rest, note) => {
	const at = panes();
	board(MAYA);
	show({ ...rest, words: "words" in rest ? [] : EXACT, state });
	read();
	expect(await press(at.field())).toBe(false);
	expect(at.send()).toBeNull();
	expect(at.view()?.textContent).toContain(note);
	expect(asked).toEqual([]);
});

test.each([
	["is gone", [NOTES]],
	["is done", [{ ...MAYA, isDone: true as const }, NOTES]],
	["is another workspace's", [{ ...MAYA, workspaceId: "w2" }, NOTES]],
])("a view whose item %s isn't drawn", async (_, items) => {
	const at = panes();
	board(...items);
	show();
	read();
	expect(at.view()).toBeNull();
	await press(at.field());
	expect(asked).toEqual([]);
});

test("a split draws it once, under the row", () => {
	const at = panes("t1", "t2");
	board(MAYA);
	show();
	expect(document.querySelectorAll("[data-fleet-words]")).toHaveLength(1);
	expect(at.view()?.closest("[data-testid]")).toBe(
		at.row().closest("[data-testid]"),
	);
});

test("the list folds while words show, and comes back", async () => {
	const at = panes();
	board(NOTES, MAYA);
	await click(at.find("[data-fleet-action-list]") as Element, 0);
	expect(at.find("[data-fleet-action-line]")).not.toBeNull();
	show();
	expect(at.find("[data-fleet-action-line]")).toBeNull();
	// ⌃⌥O means the item whose words show, and not the row's.
	expect(at.memo().textContent).toBe("⌃⌥OOpen in app");
	expect(at.row().textContent).toBe("Open 2Read the notes");
	show(null);
	expect(at.row().textContent).toBe("⌃⌥OOpen 2");
	expect(at.find("[data-fleet-action-line]")).not.toBeNull();
});

test("⌃⌥O opens the words' item also when the workspace has no next one", () => {
	const at = panes();
	board({ ...MAYA, isKeyless: true });
	show();
	expect(at.memo().textContent).toBe("⌃⌥OOpen in app");
	// With the workspace on two Macs the key opens nothing.
	board(MAYA, { ...MAYA, hostId: "h2" });
	expect(at.memo().textContent).toBe("Open in app");
});

test("Open in app opens the item, and a press on the row still does", async () => {
	const at = panes();
	board(MAYA);
	answer = () => ({ op: "open-action", opened: true });
	await click(at.row(), 0);
	show();
	read();
	await click(at.memo());
	const open = { op: "open-action", hostId: "h1", workspace: "w1", id: "7" };
	expect(asked).toEqual([open, open]);
});

test.each([
	["the terminal", (at: ReturnType<typeof panes>) => at.field()],
	["the view", (at: ReturnType<typeof panes>) => at.send() as HTMLElement],
])("Escape in %s closes the words and returns the focus", async (_, find) => {
	const at = panes();
	focus.mockImplementation(() => at.field().focus());
	board(MAYA);
	show();
	find(at).focus();
	const press = { key: "Escape", code: "Escape" };
	expect(fireEvent.keyDown(find(at), press)).toBe(false);
	await settle();
	expect(at.view()).toBeNull();
	expect(document.activeElement).toBe(at.field());
	expect(typed).not.toHaveBeenCalled();
	expect(asked).toEqual([
		{ op: "open-hide", hostId: "h1", workspace: "w1", id: "7" } as never,
	]);
	// The file goes a moment later. Until then its words stay closed.
	show({ note: "again" });
	expect(at.view()).toBeNull();
	show({ state: "loading", sha256: "", words: [] });
	expect(at.view()).not.toBeNull();
});

test("typing goes to the terminal and closes nothing", () => {
	const at = panes();
	board(MAYA);
	show();
	expect(fireEvent.keyDown(at.field(), { key: "n", code: "KeyN" })).toBe(true);
	expect(at.view()).not.toBeNull();
});

test.each([
	["left two minutes ago", () => type("Fix the")],
	["got back with Up", () => type("\x1b[A")],
	[
		"may have from before this window",
		() => act(() => usePromptsStore.setState({ prompts: new Map() })),
	],
])("⌥↩ is a new line in a prompt the user %s", async (_, begin) => {
	const at = panes();
	begin();
	act(() => useFleetAsksStore.getState().endDrafts(Date.now() + 180_000));
	board(MAYA);
	show();
	read();
	expect(at.send()?.textContent).toBe("Yes, send");
	expect(await press(at.field())).toBe(true);
	expect(asked).toEqual([]);
	await click(at.send() as Element);
	expect(sends()).toHaveLength(1);
});

test("⌥↩ sends again once the user sent the prompt", async () => {
	const at = panes();
	type("Fix the");
	type("\r");
	board(MAYA);
	show();
	read();
	expect(at.send()?.textContent).toBe("⌥↩\uFE0EYes, send");
	await press(at.field());
	expect(sends()).toHaveLength(1);
});

test("under the chat view only a click sends", async () => {
	const at = panes();
	board(MAYA);
	show();
	at.cover();
	read();
	expect(at.send()?.textContent).toBe("Yes, send");
	await press(at.field());
	expect(asked).toEqual([]);
	// That view writes to the prompt too, so nobody knows what is in it now.
	at.cover(false);
	expect(at.send()?.textContent).toBe("Yes, send");
	expect(await press(at.field())).toBe(true);
	expect(asked).toEqual([]);
	read();
	await click(at.send() as Element);
	expect(sends()).toHaveLength(1);
});

test("a press on the chat's pill of several shows the list in place of the words", async () => {
	const at = panes();
	at.cover();
	board(MAYA, { ...MAYA, id: "8", label: "Read the notes" });
	show();
	read();
	await settle();
	await click(at.row());
	expect(at.view() === null).toBe(true);
	expect(at.find("[data-fleet-action-line]")).not.toBeNull();
});

test.each([
	["person", { person: " " }],
	["network", { network: "" }],
])("words for no %s can't be sent", async (_, rest) => {
	const at = panes();
	board(MAYA);
	show(rest);
	read();
	expect(at.send()).toBeNull();
	await press(at.field());
	expect(asked).toEqual([]);
});

test("the view and the list fit a short terminal", async () => {
	const box = spyOn(HTMLElement.prototype, "getBoundingClientRect");
	try {
		// 34 px between the top of the pane and the row.
		box.mockImplementation(function (this: HTMLElement) {
			return this.hasAttribute("data-pane")
				? new DOMRect(0, 0, 400, 66)
				: new DOMRect(100, 38, 300, 28);
		});
		const at = panes();
		board(MAYA, NOTES);
		await click(at.find("[data-fleet-action-list]") as Element, 0);
		expect(
			at.find("[data-fleet-action-line]")?.closest("ul")?.style.maxHeight,
		).toBe("34px");
		show();
		expect(at.find("[data-fleet-words-scroll]")?.className).toContain("h-7");
		expect(at.view()?.querySelector(".max-h-42")).toBeNull();
		expect(at.messages()).toEqual(EXACT);
		// The name and the network are read as the words are, and never cut.
		expect(
			at.find("[data-fleet-words-scroll] [data-fleet-recipient]")?.textContent,
		).toBe("To MayaSignal");
		// One line has no boxes, so a number says where each message begins.
		expect(at.view()?.textContent).toContain("1/2");
		expect(at.view()?.textContent).toContain("2/2");
	} finally {
		box.mockRestore();
	}
});

const RETURN = { altKey: false };
const answersSent = () => asked.filter(({ op }) => op === "answer");
/** The recommendation in the agent's empty box, in view for long enough. */
async function inBox() {
	terminals.t1.screen(EMPTY_BOX);
	// happy-dom lays nothing out, and the answer needs room.
	Object.defineProperty(HTMLElement.prototype, "clientHeight", {
		configurable: true,
		value: 400,
	});
	const at = panes();
	act(() => at.field().focus());
	board(MAYA);
	ask();
	const filled = () => at.find("[data-fleet-prompt-answer]");
	expect(filled()?.textContent).toStartWith("Yes");
	read();
	return { ...at, filled };
}

test("words take the answer out of the agent's box, and Return is the terminal's", async () => {
	const at = await inBox();
	show();
	expect(at.filled()).toBeNull();
	read();
	expect(await press(at.field(), RETURN)).toBe(true);
	expect(asked).toEqual([]);
	expect(at.send()).not.toBeNull();
});

test("no key that closes the words, or comes right after them, sends the answer in the box", async () => {
	const at = await inBox();
	show();
	read();
	await press(at.field());
	expect(sends()).toHaveLength(1);
	show(null);
	expect(at.filled()).not.toBeNull();
	await press(at.field());
	await press(at.field(), RETURN);
	time += 499;
	await press(at.field());
	await press(at.field(), RETURN);
	expect(answersSent()).toEqual([]);
	time += 1;
	await press(at.field(), RETURN);
	expect(answersSent()).toHaveLength(1);
});

test("words that only flash by still hold Return back from the answer in the box", async () => {
	const at = await inBox();
	show();
	time += 100;
	show(null);
	expect(at.filled()).not.toBeNull();
	expect(await press(at.field(), RETURN)).toBe(false);
	expect(asked).toEqual([]);
	read();
	await press(at.field(), RETURN);
	expect(answersSent()).toHaveLength(1);
});

test("an answer drawn in the box isn't the user's typing, so ⌥↩ sends the words over it", async () => {
	const at = await inBox();
	show();
	read();
	expect(await press(at.field())).toBe(false);
	expect(sends()).toHaveLength(1);
});

test("the Return that sent the answer in the box leaves the prompt empty", async () => {
	const at = await inBox();
	act(() => usePromptsStore.getState().forget(askPlace("h1", "w1", "t1")));
	answer = () => ({ op: "answer", sent: true, uncertain: false, why: null });
	await press(at.field(), RETURN);
	expect(answersSent()).toHaveLength(1);
	answer = () => ({ op: "open-send", result: "sent" });
	show();
	read();
	expect(await press(at.field())).toBe(false);
	expect(sends()).toHaveLength(1);
});

test("what the user types while the answer in the box goes in is still in the prompt", async () => {
	const at = await inBox();
	const { promise, resolve } = Promise.withResolvers<unknown>();
	answer = () => promise;
	await press(at.field(), RETURN);
	type("wait");
	resolve({ op: "answer", sent: true, uncertain: false, why: null });
	await settle();
	// The user's draft gets old, and the text stays.
	act(() => useFleetAsksStore.setState({ drafts: new Map() }));
	show();
	read();
	expect(await press(at.field())).toBe(true);
	expect(sends()).toEqual([]);
});

describe("on one line", () => {
	const RealObserver = globalThis.ResizeObserver;
	let box: { mockRestore: () => void };
	let height: number;
	let observers: Set<() => void>;
	beforeEach(() => {
		// 34 px between the top of the pane and the row.
		box = spyOn(
			HTMLElement.prototype,
			"getBoundingClientRect",
		).mockImplementation(function (this: HTMLElement) {
			return this.hasAttribute("data-pane")
				? new DOMRect(0, 0, 400, 66)
				: new DOMRect(100, 38, 300, 28);
		});
		height = 28;
		observers = new Set();
		globalThis.ResizeObserver = class {
			constructor(private readonly onSize: () => void) {}
			observe() {
				observers.add(this.onSize);
			}
			unobserve() {}
			disconnect() {
				observers.delete(this.onSize);
			}
		} as unknown as typeof ResizeObserver;
		Object.defineProperties(HTMLElement.prototype, {
			clientHeight: { configurable: true, get: () => 28 },
			scrollHeight: { configurable: true, get: () => height },
		});
	});
	afterEach(() => {
		globalThis.ResizeObserver = RealObserver;
		Reflect.deleteProperty(HTMLElement.prototype, "clientHeight");
		Reflect.deleteProperty(HTMLElement.prototype, "scrollHeight");
		box.mockRestore();
	});
	/** The pane got another size, and the words another height. */
	const resize = (to: number) => {
		height = to;
		act(() => {
			for (const onSize of observers) onSize();
		});
	};
	const TOO_LONG = "Too long to show here";
	const start = (rest: Partial<FleetWords> = {}) => {
		const at = panes();
		board(MAYA);
		show({ words: ["See you at six"], ...rest });
		return at;
	};

	test("words that are all in view can be sent, a pixel of a taller font included", async () => {
		height = 29;
		const at = start();
		expect(at.view()?.textContent).not.toContain(TOO_LONG);
		expect(at.send() === null).toBe(false);
		read();
		await press(at.field());
		expect(sends()).toHaveLength(1);
	});

	test("without all of the words in view there is no send button, and the app is the way to them", () => {
		height = 56;
		const at = start();
		read();
		expect(at.send() === null).toBe(true);
		expect(at.view()?.textContent).toContain(TOO_LONG);
		expect(at.memo().closest(".invisible")).toBeNull();
		expect(at.messages()).toEqual(["See you at six"]);
	});

	test("without all of the words in view ⌥↩ sends nothing, and the terminal doesn't get it", async () => {
		height = 56;
		const at = start();
		read();
		expect(await press(at.field())).toBe(false);
		expect(asked).toEqual([]);
	});

	test("a new size measures again, and the user reads what came into view anew", async () => {
		const at = start();
		read();
		resize(56);
		expect(at.send() === null).toBe(true);
		await press(at.field());
		resize(28);
		await press(at.field());
		await click(at.send() as Element);
		expect(asked).toEqual([]);
		read();
		await click(at.send() as Element);
		expect(sends()).toHaveLength(1);
	});

	test("a new state and new words are measured too", () => {
		const at = start();
		expect(at.send() === null).toBe(false);
		height = 56;
		show({ words: ["See you at six"], state: "changed", at: 101 });
		expect(at.send() === null).toBe(true);
		height = 28;
		show({ words: ["At seven"], sha256: OTHER_HASH, at: 102 });
		expect(at.send() === null).toBe(false);
		height = 56;
		show({ words: ["See you at six"], at: 103 });
		expect(at.send() === null).toBe(true);
	});

	test("a press that began while they fitted doesn't send once they don't", async () => {
		const at = start();
		read();
		const send = at.send() as Element;
		fireEvent.mouseDown(send, { detail: 1 });
		// Nothing has drawn the new size yet.
		height = 56;
		fireEvent.click(send, { detail: 1 });
		await settle();
		await press(at.field());
		expect(asked).toEqual([]);
	});
});
