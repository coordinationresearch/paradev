import {
	afterAll,
	afterEach,
	beforeEach,
	expect,
	mock,
	spyOn,
	test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { Terminal } from "@xterm/xterm";
import type { FleetAsk } from "main/lib/fleet-asks";
import type { FleetLaunchReply } from "main/lib/fleet-launch";
import { useRef, useState } from "react";
import type { WaitingMessage } from "shared/types/waiting-messages";
import type { FleetSendResult } from "../../utils/fleetAsks";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { act, cleanup, fireEvent, render } = await import(
	"@testing-library/react"
);
const { toast } = await import("@superset/ui/sonner");
const { StoryElectronTrpcProvider } = await import(
	"renderer/lib/storybook/StoryElectronTrpcProvider"
);
const { useFleetAsksStore } = await import("../../utils/fleetAsks");
const { useHotkeyOverridesStore } = await import(
	"renderer/hotkeys/stores/hotkeyOverridesStore"
);
const { focusSince } = await import("../../utils/focusSince");
const { isPromptEmpty, usePromptsStore } = await import("../../utils/prompts");
const { useWaitingMessagesStore } = await import("../../utils/waitingMessages");
const { FleetSuggestionStrip } = await import("./FleetSuggestionStrip");
const { draftOf, sendingDraft } = await import(
	"../../../workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/components/TerminalRichInput/terminalDrafts"
);

const ask = (terminal: string): FleetAsk => ({
	hostId: "h1",
	workspace: "w1",
	terminal,
	id: `question-${terminal}`,
	hash: "a1",
	ask: "Ship the blue icon?",
	recommendation: `Yes, ship ${terminal}`,
});

const YES = { n: 1, text: "Yes, and the red one", sends: true };
const TELL = { n: 2, text: "Tell the design channel first", sends: false };
const suggested = (terminal: string, set = "s1", items = [YES, TELL]) => ({
	...ask(terminal),
	suggestions: { set, items },
});

/** What the strip reads of an xterm, and every way it could write to one. */
function fakeTerminal() {
	const data = new Set<(data: string) => void>();
	const user = new Set<() => void>();
	const on =
		<T,>(listeners: Set<T>) =>
		(listener: T) => {
			listeners.add(listener);
			return { dispose: () => listeners.delete(listener) };
		};
	const drawn = new Set<() => void>();
	const active = {
		viewportY: 0,
		baseY: 0,
		getLine: (row: number) => ({
			translateToString: () => screen[row] ?? "",
			// Codex's hint is drawn dim.
			getCell: (col: number) => ({
				getChars: () => screen[row]?.[col] ?? "",
				isDim: () => 1,
				isBgRGB: () => false,
			}),
		}),
	};
	let screen: string[] = [];
	const writes = {
		input: mock(),
		paste: mock(),
		write: mock(),
		focus: mock(),
		blur: mock(),
		scrollToBottom: mock(),
	};
	return {
		writes,
		terminal: {
			...writes,
			buffer: { active },
			cols: 80,
			rows: 24,
			options: { theme: {} },
			onRender: on(drawn),
			onScroll: on(new Set()),
			onWriteParsed: on(new Set()),
			onResize: on(new Set()),
			onData: on(data),
			_core: { coreService: { onUserInput: on(user) } },
		} as unknown as Terminal,
		active,
		/** The agent's screen, drawn now or not yet. */
		show(this: { terminal: Terminal }, rows: string[], isDrawn = true) {
			screen = rows;
			if (!this.terminal.element) {
				const element = document.createElement("div");
				element.innerHTML = '<div class="xterm-screen"></div>';
				document.body.append(element);
				Object.assign(this.terminal, { element });
			}
			if (isDrawn) for (const listener of drawn) listener();
		},
		emit(text: string, isTyped: boolean) {
			if (isTyped) for (const listener of user) listener();
			for (const listener of data) listener(text);
		},
	};
}

function Pane({
	id,
	hostId,
	terminal,
	onKey,
}: {
	id: string;
	hostId: string | null;
	terminal: Terminal;
	onKey: (event: KeyboardEvent) => void;
}) {
	const surface = useRef<HTMLDivElement>(null);
	const field = useRef<HTMLTextAreaElement>(null);
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: the pane takes drops.
		<div data-testid={id} onDrop={onDrop} onDragEnter={onDrop}>
			<div ref={surface}>
				<textarea
					aria-label={id}
					onKeyDown={(event) => onKey(event.nativeEvent)}
					onKeyUp={(event) => onKey(event.nativeEvent)}
				/>
			</div>
			<FleetSuggestionStrip
				hostId={hostId}
				workspaceId="w1"
				terminalId={id}
				terminal={terminal}
				surfaceRef={surface}
				fieldRef={field}
				typeAnswer={async (ask, pick) => {
					typed.push([ask.terminal, pick.text]);
					return typeIt();
				}}
			/>
		</div>
	);
}

/** happy-dom lays nothing out, so every box has this. */
let paneHeight: number;
Object.defineProperty(HTMLElement.prototype, "clientHeight", {
	configurable: true,
	get: () => paneHeight,
});

const onDrop = mock();
let answer: () => FleetLaunchReply | null | Promise<FleetLaunchReply | null>;
let asked: unknown[];
/** What the terminal's Mac says of an answer. Null is that it typed nothing. */
let typeIt: () => Promise<FleetSendResult | null>;
let typed: unknown[];
const toasts = {
	error: spyOn(toast, "error"),
	warning: spyOn(toast, "warning"),
};
const animate = mock();

beforeEach(() => {
	useFleetAsksStore.setState(useFleetAsksStore.getInitialState(), true);
	usePromptsStore.setState(usePromptsStore.getInitialState(), true);
	useWaitingMessagesStore.setState({ messages: {} });
	paneHeight = 400;
	asked = [];
	typed = [];
	typeIt = async () => null;
	onDrop.mockReset();
	animate.mockReset();
	HTMLElement.prototype.animate = animate;
	answer = () => ({ op: "answer", sent: true, why: null, uncertain: false });
	for (const spy of Object.values(toasts)) {
		spy.mockReset();
		spy.mockImplementation(() => "");
	}
});
afterEach(cleanup);
afterAll(async () => {
	Reflect.deleteProperty(HTMLElement.prototype, "clientHeight");
	for (const spy of Object.values(toasts)) spy.mockRestore();
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

function panes(hostId: string | null = "h1") {
	const fakes = { t1: fakeTerminal(), t2: fakeTerminal() };
	const onKey = mock((_event: KeyboardEvent) => {});
	const app = (shows = true, host = hostId) => (
		<StoryElectronTrpcProvider
			answers={{
				"window.askFleetLaunch": (input) => {
					asked.push(input);
					return answer();
				},
			}}
		>
			{shows && (
				<Pane
					id="t1"
					hostId={host}
					terminal={fakes.t1.terminal}
					onKey={onKey}
				/>
			)}
			<Pane id="t2" hostId={host} terminal={fakes.t2.terminal} onKey={onKey} />
		</StoryElectronTrpcProvider>
	);
	const view = render(app());
	return {
		...fakes,
		onKey,
		/** The first terminal's tab goes, or comes back. */
		show: (shows: boolean) => view.rerender(app(shows)),
		/** This window finds which Mac the terminals are on. */
		setHost: (host: string) => view.rerender(app(true, host)),
		pane: (id: string) => view.getByTestId(id),
		strip: (id: string) =>
			view.getByTestId(id).querySelector("[data-fleet-suggestion]"),
		box: (id: string) => view.getByLabelText(id),
		rows: (id: string) =>
			[...view.getByTestId(id).querySelectorAll("[data-fleet-suggestion]")].map(
				(row) => row.textContent,
			),
		row: (id: string, n: number) =>
			view
				.getByTestId(id)
				.querySelector(`[data-fleet-suggestion="${n}"]`) as Element,
		pencil: (id: string, n: number) =>
			view
				.getByTestId(id)
				.querySelector(`[data-fleet-suggestion-edit="${n}"]`) as Element,
		field: (id: string) =>
			view
				.getByTestId(id)
				.querySelector<HTMLTextAreaElement>("[data-fleet-suggestion-field]"),
		/** The recommendation in the agent's own box. */
		filled: (id: string) =>
			view.getByTestId(id).querySelector("[data-fleet-prompt-answer]"),
		missed: (id: string) =>
			view.getByTestId(id).querySelector("[data-fleet-missed-answer]"),
	};
}

const isEmpty = (id: string) =>
	isPromptEmpty(usePromptsStore.getState(), `h1|w1|${id}`);
const list = (...asks: FleetAsk[]) =>
	act(() => useFleetAsksStore.getState().setAsks(asks));
/** The suggested answers open over the terminal, until the next click. */
const openAnswers = (at: ReturnType<typeof panes>, id = "t1") =>
	fireEvent.click(
		at.pane(id).querySelector("[data-fleet-more-answers]") as Element,
	);
const TAKE = { key: "Enter", altKey: true };
const press = (box: Element | null, more = {}) =>
	act(async () => {
		fireEvent.keyDown(box as Element, { ...TAKE, ...more });
	});
const RETURN = { key: "Enter", code: "Enter", altKey: false };
const write = (field: Element | null, value: string) =>
	fireEvent.change(field as Element, { target: { value } });
const refuse = (why: string) => () =>
	({ op: "answer", sent: false, why, uncertain: false }) as const;
/** A launcher that answers once the test says so. */
function later() {
	const { promise, resolve } = Promise.withResolvers<FleetLaunchReply | null>();
	answer = () => promise;
	return (reply: FleetLaunchReply | null) => act(async () => resolve(reply));
}

test("each terminal shows its own recommendation, and no board shows nothing", () => {
	const at = panes();
	expect(at.strip("t1")).toBeNull();
	list(ask("t1"));
	expect(at.strip("t1")?.textContent).toContain("Yes, ship t1");
	expect(at.strip("t2")).toBeNull();
	list();
	expect(at.strip("t1")).toBeNull();
});

test("no strip until the window knows the terminal's Mac", () => {
	const at = panes(null);
	list(ask("t1"));
	expect(at.strip("t1")).toBeNull();
});

test("⌥↩ sends the question's own ids once, and the strip goes", async () => {
	const at = panes();
	list(ask("t1"), ask("t2"));
	await press(at.box("t1"));
	await press(at.box("t1"), { repeat: true });
	await press(at.box("t1"), { repeat: true, altKey: false });
	fireEvent.keyUp(at.box("t1"), { key: "Enter" });
	expect(asked).toEqual([
		{
			op: "answer",
			action: "take",
			hostId: "h1",
			workspace: "w1",
			terminal: "t1",
			id: "question-t1",
			hash: "a1",
		},
	]);
	expect(at.onKey).not.toHaveBeenCalled();
	expect(at.strip("t1")).toBeNull();
	expect(at.strip("t2")).not.toBeNull();
	for (const spy of Object.values(toasts)) expect(spy).not.toHaveBeenCalled();

	await press(at.box("t1"));
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toHaveLength(1);
});

test("an answer the terminal's Mac typed never goes to the launcher too", async () => {
	typeIt = async () => ({ isSent: true });
	const at = panes();
	list(ask("t1"));
	await press(at.box("t1"));
	await press(at.box("t1"));
	expect(typed).toEqual([["t1", "Yes, ship t1"]]);
	expect(asked).toEqual([]);
	expect(at.strip("t1")).toBeNull();
	expect(at.missed("t1")).toBeNull();
});

test.each([
	[
		"may have typed it",
		async () => ({ isSent: false, why: null, uncertain: true }) as const,
	],
	[
		"broke",
		async () => {
			throw new Error("no");
		},
	],
])("when that Mac %s, nothing sends it again", async (_name, says) => {
	typeIt = says;
	const at = panes();
	at.t1.emit("\r", true);
	expect(isEmpty("t1")).toBe(true);
	list(ask("t1"));
	await press(at.box("t1"));
	// The answer may stand in the prompt, not sent.
	expect(isEmpty("t1")).toBe(false);
	expect(asked).toEqual([]);
	expect(at.missed("t1")?.textContent).toContain("May have been sent");
	expect(at.strip("t1")).toBeNull();
	await press(at.box("t1"));
	expect(typed).toHaveLength(1);
});

test.each([
	["Return alone", { altKey: false }],
	["⌥⇧↩", { shiftKey: true }],
	["⌃⌥↩", { ctrlKey: true }],
	["⌥⌘↩", { metaKey: true }],
	["another key", { key: "a" }],
	["a ⌥↩ held since before the strip", { repeat: true }],
	["an input method's ⌥↩", { keyCode: 229 }],
])("%s reaches the terminal unchanged", async (_name, key) => {
	const at = panes();
	list(ask("t1"));
	await press(at.box("t1"), key);
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(at.onKey.mock.calls[0]?.[0].defaultPrevented).toBe(false);
	expect(asked).toEqual([]);
});

test("a message that waits there is the user's answer, so there's no Take beside it", async () => {
	const at = panes();
	list(ask("t1"), ask("t2"));
	const message: WaitingMessage = {
		terminalId: "t1",
		workspaceId: "w1",
		hostId: "h1",
		sessionId: null,
		text: "No, the green one",
		status: "waiting",
		read: "live",
		rev: 1,
		changedAt: 1,
	};
	act(() => useWaitingMessagesStore.setState({ messages: { t1: message } }));
	expect(at.strip("t1")).toBeNull();
	expect(at.strip("t2")).not.toBeNull();
	await press(at.box("t1"));
	expect(asked).toEqual([]);
	expect(at.onKey).toHaveBeenCalledTimes(1);
	act(() => useWaitingMessagesStore.setState({ messages: {} }));
	expect(at.strip("t1")).not.toBeNull();
});

test("⌥↩ in a terminal with no strip isn't caught for another's", async () => {
	const at = panes();
	list(ask("t1"));
	await press(at.box("t2"));
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toEqual([]);
});

test("a Return still held after Take reaches no other terminal", async () => {
	const at = panes();
	list(ask("t1"));
	await press(at.box("t1"));
	await press(at.box("t2"), { repeat: true, altKey: false });
	fireEvent.keyUp(at.box("t2"), { key: "Enter" });
	expect(at.onKey).not.toHaveBeenCalled();
	await press(at.box("t2"), { altKey: false });
	expect(at.onKey).toHaveBeenCalledTimes(1);
});

test("a new question gets a new button, so a click begun on the old one misses", () => {
	const at = panes();
	list(ask("t1"));
	const before = at.strip("t1");
	list({ ...ask("t1"), hash: "a2" });
	expect(at.strip("t1")).toBe(before);
	list({ ...ask("t1"), id: "next", recommendation: "No, wait" });
	expect(at.strip("t1")).not.toBe(before);
});

test("a click sends once, and the strip goes before the launcher answers", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	const strip = at.strip("t1") as Element;
	const reply = later();
	expect(fireEvent.mouseDown(strip)).toBe(false);
	await act(async () => {
		fireEvent.click(strip);
		fireEvent.click(strip);
	});
	expect(at.strip("t1")).toBeNull();
	expect(at.pane("t1").textContent).toBe("");
	await press(at.box("t1"));
	await press(at.box("t1"), digit(1));
	expect(asked).toHaveLength(1);
	expect(at.onKey).not.toHaveBeenCalled();
	list({ ...suggested("t1"), id: "repainted", hash: "a2" });
	expect(at.strip("t1")).toBeNull();
	await reply({ op: "answer", sent: true, why: null, uncertain: false });
	expect(at.pane("t1").textContent).toBe("");
});

test("⌥↩ is the terminal's again for a message the user has begun during a send", async () => {
	const at = panes();
	list(ask("t1"));
	later();
	await press(at.box("t1"));
	act(() => at.t1.emit("n", true));
	fireEvent.keyUp(at.box("t1"), { key: "Enter" });
	await press(at.box("t1"));
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toHaveLength(1);
});

test("a refusal while the user types leaves the user the keys, and a click still sends", async () => {
	const at = panes();
	list(ask("t1"));
	const reply = later();
	await press(at.box("t1"));
	fireEvent.keyUp(at.box("t1"), { key: "Enter" });
	act(() => at.t1.emit("n", true));
	await reply(refuse("The screen changed")());
	expect(at.rows("t1")).toEqual(["Yes, ship t1recommended"]);
	await press(at.box("t1"));
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toHaveLength(1);
	await act(async () => {
		fireEvent.click(at.strip("t1") as Element);
	});
	expect(asked).toHaveLength(2);
});

test("a refusal the user dismisses while the user types leaves the user the keys", async () => {
	const at = panes();
	list(ask("t1"));
	const reply = later();
	await press(at.box("t1"));
	fireEvent.keyUp(at.box("t1"), { key: "Enter" });
	act(() => at.t1.emit("n", true));
	await reply(refuse("The screen changed")());
	fireEvent.click(
		at.missed("t1")?.querySelector('[aria-label="Dismiss"]') as Element,
	);
	await press(at.box("t1"));
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toHaveLength(1);
});

test("a key the strip never offered is the terminal's during a send", async () => {
	const at = panes();
	list(ask("t1"));
	later();
	await press(at.box("t1"));
	await press(at.box("t1"), digit(3));
	expect(at.onKey).toHaveBeenCalledTimes(1);
	await press(at.box("t1"));
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toHaveLength(1);
});

test("the launcher's word on an answer another window sent reads as one line", async () => {
	const at = panes();
	list(ask("t1"));
	answer = refuse("An answer is already on its way");
	await press(at.box("t1"));
	expect(at.missed("t1")?.textContent).toBe(
		"Not sent: An answer is already on its way",
	);
});

test("an open answer can't be sent while a message waits, and keeps its words", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	await press(at.box("t1"), digit(2));
	write(at.field("t1"), "Tell them on Monday");
	const message = { text: "x" } as never;
	act(() => useWaitingMessagesStore.setState({ messages: { t1: message } }));
	expect(at.pane("t1").textContent).toContain(
		"your waiting message goes first",
	);
	const button = at.pane("t1").querySelector('[aria-label="Send"]') as Element;
	expect(button.getAttribute("aria-disabled")).toBe("true");
	await press(at.field("t1"), RETURN);
	fireEvent.keyUp(at.field("t1") as Element, RETURN);
	await act(async () => {
		fireEvent.click(button);
	});
	expect(asked).toEqual([]);
	expect(at.field("t1")?.value).toBe("Tell them on Monday");
	act(() => useWaitingMessagesStore.setState({ messages: {} }));
	await press(at.field("t1"), RETURN);
	expect(asked).toHaveLength(1);
});

test("an open answer takes the focus its pane's terminal has when it comes back", () => {
	const at = panes(null);
	act(() => {
		list(suggested("t1"), suggested("t2"));
		for (const id of ["t1", "t2"]) {
			const store = useFleetAsksStore.getState();
			const question = store.asks.get(`h1|w1|${id}`);
			if (question) store.edit({ ask: question, set: "s1", ...YES });
		}
	});
	at.box("t1").focus();
	expect(at.field("t1")).toBeNull();
	at.setHost("h1");
	expect(at.field("t2")).not.toBeNull();
	expect(document.activeElement).toBe(at.field("t1"));
});

test("a tab the user comes back to doesn't offer the answer that's on its way", async () => {
	const at = panes();
	list(ask("t1"));
	const reply = later();
	await press(at.box("t1"));
	at.show(false);
	at.show(true);
	expect(at.strip("t1")).toBeNull();
	await reply(refuse("The screen changed")());
	expect(at.strip("t1")).not.toBeNull();
	expect(at.missed("t1")?.textContent).toBe("Not sent: The screen changed");
	for (const spy of Object.values(toasts)) expect(spy).not.toHaveBeenCalled();
});

test("a refusal says so in a toast when its tab isn't on screen", async () => {
	const at = panes();
	const away = document.createElement("div");
	away.setAttribute("inert", "");
	document.body.append(away);
	Object.assign(at.t1.terminal, {
		element: away.appendChild(document.createElement("div")),
	});
	list(suggested("t1"));
	openAnswers(at);
	const reply = later();
	await press(at.box("t1"), digit(1));
	at.show(false);
	await reply(refuse("The screen changed")());
	expect(toasts.warning.mock.calls).toEqual([
		["An answer wasn't sent", { description: "The screen changed" }],
	]);
	at.show(true);
	expect(at.missed("t1")?.textContent).toBe("Not sent: The screen changed");
	away.remove();
});

test.each([
	["a key", "y", true, false],
	["a paste", "\x1b[200~yes\x1b[201~", true, false],
	["a focus event", "\x1b[I", false, true],
	["a mouse report", "\x1b[<0;10;5M", true, true],
	["a cursor reply", "\x1b[12;4R", false, true],
	["a color reply", "\x1b]11;rgb:0000/0000/0000\x1b\\", false, true],
])("after %s", (_name, data, isTyped, stays) => {
	const at = panes();
	list(ask("t1"), ask("t2"));
	act(() => at.t1.emit(data, isTyped));
	expect(at.strip("t1") !== null).toBe(stays);
	expect(at.strip("t2")).not.toBeNull();
});

test("a refusal brings the strip back with why, and can be pressed again", async () => {
	const at = panes();
	list(ask("t1"));
	answer = refuse("There's a draft in the box");
	await press(at.box("t1"));
	expect(at.missed("t1")?.textContent).toBe(
		"Not sent: There's a draft in the box",
	);
	expect(at.strip("t1")).not.toBeNull();
	fireEvent.keyUp(at.box("t1"), { key: "Enter" });
	later();
	await press(at.box("t1"));
	expect(asked).toHaveLength(2);
	expect(at.missed("t1")).toBeNull();
	expect(at.strip("t1")).toBeNull();
});

test("a launcher that isn't there sent nothing", async () => {
	const at = panes();
	list(ask("t1"));
	answer = () => null;
	await press(at.box("t1"));
	expect(at.missed("t1")?.textContent).toBe(
		"Not sent: The launcher didn't answer",
	);
	expect(at.strip("t1")).not.toBeNull();
});

test.each([
	[
		"an uncertain answer",
		() => ({ op: "answer", sent: false, why: null, uncertain: true }) as const,
	],
	[
		"a call that broke",
		() => {
			throw new Error("gone");
		},
	],
])("%s may have arrived, so there's no second press", async (_name, reply) => {
	const at = panes();
	list(ask("t1"));
	answer = reply;
	await press(at.box("t1"));
	fireEvent.keyUp(at.box("t1"), { key: "Enter" });
	expect(at.missed("t1")?.textContent).toContain("May have been sent");
	expect(at.missed("t1")?.textContent).toContain("Yes, ship t1");
	list(ask("t1"));
	expect(at.strip("t1")).toBeNull();
	await press(at.box("t1"));
	expect(asked).toHaveLength(1);
	fireEvent.click(
		at.missed("t1")?.querySelector('[aria-label="Dismiss"]') as Element,
	);
	expect(at.missed("t1")).toBeNull();
});

test("a newer question keeps its rows when the one before it is refused", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	const reply = later();
	await press(at.box("t1"), digit(1));
	list({ ...ask("t1"), id: "next", ask: "And?", recommendation: "No, wait" });
	await reply(refuse("The agent said something new")());
	expect(at.rows("t1")).toEqual(["⌥↩\uFE0ENo, waitrecommended"]);
	expect(at.missed("t1")?.textContent).toBe(
		`Not sent: The agent said something new${YES.text}`,
	);
});

test("nothing the strip does writes to, focuses or scrolls the terminal", async () => {
	const at = panes();
	list(ask("t1"));
	await press(at.box("t1"));
	list();
	for (const spy of Object.values(at.t1.writes)) {
		expect(spy).not.toHaveBeenCalled();
	}
});

/** ⌥ and a number, as a Mac's own layout types it. */
const digit = (n: number, more = {}) => ({
	key: ["¡", "™", "£", "¢"][n - 1],
	code: `Digit${n}`,
	...more,
});
const press1 = {
	op: "answer",
	action: "suggested",
	hostId: "h1",
	workspace: "w1",
	terminal: "t1",
	id: "question-t1",
	hash: "a1",
	set: "s1",
	n: 1,
	text: YES.text,
	edited: false,
};
/** Long enough that a click was aimed at what's drawn. */
const settle = () => Bun.sleep(510);

test("suggested answers are rows under the recommendation, in key order", () => {
	const at = panes();
	list(suggested("t1"), ask("t2"));
	openAnswers(at);
	expect(at.rows("t1")).toEqual([
		"⌥↩\uFE0EYes, ship t1recommended",
		"⌥1Yes, and the red one",
		"⌥2Tell the design channel firstedit first",
	]);
	expect(at.rows("t2")).toHaveLength(1);
});

test.each([
	["a Mac's own layout", {}],
	["another layout", { key: "&" }],
])("⌥1 on %s sends that row once, and the strip goes", async (_name, more) => {
	const at = panes();
	list(suggested("t1"), suggested("t2"));
	openAnswers(at);
	openAnswers(at, "t2");
	await press(at.box("t1"), digit(1, more));
	await press(at.box("t1"), digit(1, { ...more, repeat: true }));
	// The user let go of ⌥ first, so the release has another character.
	fireEvent.keyUp(at.box("t1"), { key: "1", code: "Digit1" });
	expect(asked).toEqual([press1]);
	expect(at.onKey).not.toHaveBeenCalled();
	expect(at.strip("t1")).toBeNull();
	expect(at.rows("t2")).toHaveLength(3);
});

test.each([
	["a number alone", digit(1, { altKey: false })],
	["⌃⌥1", digit(1, { ctrlKey: true })],
	["⌥⌘1", digit(1, { metaKey: true })],
	["⌥3 with two rows", digit(3)],
	["⌥4", digit(4)],
	["a ⌥1 held since before the strip", digit(1, { repeat: true })],
])("%s stays the terminal's", async (_name, key) => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	await press(at.box("t1"), key);
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(at.onKey.mock.calls[0]?.[0].defaultPrevented).toBe(false);
	expect(asked).toEqual([]);
	expect(at.field("t1")).toBeNull();
});

test("⌥1 stays the terminal's with no strip, or with no suggested answers", async () => {
	const at = panes();
	list(suggested("t1"));
	await press(at.box("t2"), digit(1));
	list(ask("t2"));
	await press(at.box("t2"), digit(1));
	await press(at.box("t2"), digit(1, { shiftKey: true }));
	expect(at.onKey).toHaveBeenCalledTimes(3);
	expect(asked).toEqual([]);
});

test("a row that can't send opens for editing by its key and its click", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	await press(at.box("t1"), digit(2));
	expect(at.field("t1")?.value).toBe(TELL.text);
	expect(at.strip("t1")).toBeNull();
	await press(at.field("t1"), { key: "Escape", code: "Escape", altKey: false });
	expect(at.field("t1")).toBeNull();
	expect(at.t1.writes.focus).toHaveBeenCalledTimes(1);
	fireEvent.click(at.row("t1", 2));
	expect(at.field("t1")?.value).toBe(TELL.text);
	expect(asked).toEqual([]);
});

test("the pencil and ⌥⇧1 open a row that sends, and nothing goes", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	expect(fireEvent.mouseDown(at.pencil("t1", 1))).toBe(false);
	fireEvent.click(at.pencil("t1", 1));
	expect(at.field("t1")?.value).toBe(YES.text);
	await press(at.field("t1"), { key: "Escape", code: "Escape", altKey: false });
	await press(at.box("t1"), digit(1, { shiftKey: true }));
	expect(at.field("t1")?.value).toBe(YES.text);
	expect(at.onKey).not.toHaveBeenCalled();
	expect(asked).toEqual([]);
	// The rows are gone, so their keys are the terminal's.
	fireEvent.keyUp(at.box("t1"), digit(1));
	await press(at.box("t1"), digit(1));
	await press(at.box("t1"));
	expect(at.onKey).toHaveBeenCalledTimes(2);
	expect(asked).toEqual([]);
});

test("the field has the focus before the key that opened it is over", () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	at.box("t1").focus();
	let focused: Element | null = null;
	const { key, code } = digit(1);
	const event = new KeyboardEvent("keydown", {
		key,
		code,
		altKey: true,
		shiftKey: true,
		bubbles: true,
		cancelable: true,
	});
	// Outside `act`, as a browser sends it.
	at.box("t1").dispatchEvent(event);
	focused = document.activeElement;
	expect(at.field("t1")).not.toBeNull();
	expect(focused).toBe(at.field("t1"));
});

test("the user's edit goes through the launcher as the user's words, never to the terminal", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	await press(at.box("t1"), digit(2));
	write(at.field("t1"), " Tell them on Monday\n");
	await press(at.field("t1"), RETURN);
	expect(asked).toEqual([
		{ ...press1, n: 2, text: "Tell them on Monday", edited: true },
	]);
	expect(at.field("t1")).toBeNull();
	expect(at.strip("t1")).toBeNull();
	const { focus, ...others } = at.t1.writes;
	expect(focus).toHaveBeenCalledTimes(1);
	for (const spy of Object.values(others)) expect(spy).not.toHaveBeenCalled();
});

test.each([
	["Return", RETURN, 0],
	["Escape", { key: "Escape", code: "Escape", altKey: false }, 3],
])("a %s still held after the field closes reaches no terminal", async (_name, key, left) => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	await press(at.box("t1"), digit(2));
	await press(at.field("t1"), key);
	await press(at.box("t1"), { ...key, repeat: true });
	await press(at.box("t2"), { ...key, repeat: true });
	fireEvent.keyUp(at.box("t1"), key);
	// Escape goes back to the open answers, and the next one closes them.
	expect(at.rows("t1")).toHaveLength(left);
	if (left) await press(at.box("t1"), key);
	expect(at.onKey).not.toHaveBeenCalled();
	await press(at.box("t1"), key);
	expect(at.onKey).toHaveBeenCalledTimes(1);
});

test("a Return held on a row reaches no terminal once the strip goes", async () => {
	const at = panes();
	list(ask("t1"));
	await press(at.strip("t1"), RETURN);
	await act(async () => {
		fireEvent.click(at.strip("t1") as Element);
	});
	await press(at.box("t1"), { ...RETURN, repeat: true });
	expect(at.onKey).not.toHaveBeenCalled();
	expect(asked).toHaveLength(1);
});

test.each([
	["⇧↩", { ...RETURN, shiftKey: true }],
	["⌥↩", { ...RETURN, altKey: true }],
	["an input method's Return", { ...RETURN, keyCode: 229 }],
	["a Return held since before the field", { ...RETURN, repeat: true }],
])("%s in the field sends nothing", async (_name, key) => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	await press(at.box("t1"), digit(2));
	await press(at.field("t1"), key);
	expect(asked).toEqual([]);
	expect(at.field("t1")).not.toBeNull();
});

test.each([
	"metaKey",
	"ctrlKey",
])("Return with %s in the field is the app's", async (modifier) => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	await press(at.box("t1"), digit(2));
	const seen = mock();
	window.addEventListener("keydown", seen);
	await press(at.field("t1"), { ...RETURN, [modifier]: true });
	window.removeEventListener("keydown", seen);
	expect(asked).toEqual([]);
	expect(seen).toHaveBeenCalledTimes(1);
	expect(at.field("t1")).not.toBeNull();
});

test("a refused edit comes back as a row with the user's words, and takes no focus", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	await press(at.box("t1"), digit(2));
	write(at.field("t1"), "Tell them on Monday");
	const reply = later();
	await press(at.field("t1"), RETURN);
	fireEvent.keyUp(at.box("t1"), RETURN);
	at.box("t2").focus();
	list(suggested("t1", "s2", NEWER));
	await reply(refuse("The question changed")());
	expect(document.activeElement).toBe(at.box("t2"));
	expect(at.missed("t1")?.textContent).toBe("Not sent: The question changed");
	expect(at.field("t1")).toBeNull();
	// The user hasn't seen the newer answers.
	expect(at.rows("t1")).toHaveLength(1);
	openAnswers(at);
	expect(at.rows("t1")).toEqual([
		"⌥↩\uFE0EYes, ship t1recommended",
		"⌥1No, wait for the red one",
		"⌥2Tell them on Mondayyour edit",
	]);
	// The user changes it again, and the row follows.
	await press(at.box("t1"), digit(2, { shiftKey: true }));
	expect(at.field("t1")?.value).toBe("Tell them on Monday");
	expect(at.missed("t1")).not.toBeNull();
	write(at.field("t1"), "Tell them today");
	await press(at.field("t1"), { key: "Escape", code: "Escape", altKey: false });
	expect(at.row("t1", 2).textContent).toContain("Tell them today");
	fireEvent.keyUp(at.box("t1"), digit(2));
	later();
	await press(at.box("t1"), digit(2));
	expect(asked.at(-1)).toEqual({
		...press1,
		n: 2,
		text: "Tell them today",
		edited: true,
	});
});

test("an edit that may have arrived isn't offered again, and can be copied", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	await press(at.box("t1"), digit(2));
	write(at.field("t1"), "Tell them on Monday");
	answer = () => ({ op: "answer", sent: false, why: null, uncertain: true });
	await press(at.field("t1"), RETURN);
	expect(at.missed("t1")?.textContent).toContain("Tell them on Monday");
	expect(
		at.missed("t1")?.querySelector('[aria-label="Copy your answer"]'),
	).not.toBeNull();
	expect(at.field("t1")).toBeNull();
	expect(at.strip("t1")).toBeNull();
});

test("an open answer outlives its question, and typing in the terminal closes it", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	await press(at.box("t1"), digit(1, { shiftKey: true }));
	list();
	expect(at.field("t1")).not.toBeNull();
	// One turn of the wheel over an agent that follows the mouse.
	act(() => at.t1.emit("\x1b[<65;10;5M\x1b[<65;10;5M", true));
	expect(at.field("t1")).not.toBeNull();
	act(() => at.t1.emit("y", true));
	expect(at.field("t1")).toBeNull();
});

test("what the user drops on the field stays out of the terminal", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	await press(at.box("t1"), digit(2));
	const text = { dataTransfer: { types: ["text/plain"] } };
	expect(fireEvent.drop(at.field("t1") as Element, text)).toBe(true);
	fireEvent.dragEnter(at.field("t1") as Element, text);
	const files = { dataTransfer: { types: ["Files"] } };
	expect(fireEvent.drop(at.field("t1") as Element, files)).toBe(false);
	expect(onDrop).not.toHaveBeenCalled();
	fireEvent.drop(at.box("t1"), text);
	expect(onDrop).toHaveBeenCalledTimes(1);
});

test("no attribute holds an answer's words, since error reports copy those", async () => {
	const at = panes();
	const words = [ask("t1").recommendation, YES.text, TELL.text, "on Monday"];
	const check = (id: string) => {
		const all = at.pane(id).querySelectorAll("*");
		expect(all.length).toBeGreaterThan(5);
		for (const { attributes } of all) {
			for (const { value } of attributes) {
				for (const text of words) expect(value).not.toContain(text);
			}
		}
	};
	list(suggested("t1"));
	openAnswers(at);
	check("t1");
	const pencil = at.pencil("t1", 1);
	const about = document.getElementById(
		pencil.getAttribute("aria-describedby") ?? "",
	);
	expect(about?.textContent).toBe(YES.text);
	await press(at.box("t1"), digit(2));
	write(at.field("t1"), "Tell them on Monday");
	check("t1");
	answer = () => ({ op: "answer", sent: false, why: null, uncertain: true });
	await press(at.field("t1"), RETURN);
	check("t1");
});

test("a key the user gave to something else in the app isn't the strip's", async () => {
	const at = panes();
	// happy-dom calls ⌥ AltGraph, which Chromium doesn't.
	const state = spyOn(KeyboardEvent.prototype, "getModifierState");
	state.mockReturnValue(false);
	useHotkeyOverridesStore.setState({
		overrides: {
			JUMP_TO_WORKSPACE_1: { version: 2, mode: "physical", chord: "alt+1" },
		},
	});
	list(suggested("t1"));
	openAnswers(at);
	expect(at.row("t1", 1).textContent).toBe(YES.text);
	await press(at.box("t1"), digit(1));
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toEqual([]);
	useHotkeyOverridesStore.setState({ overrides: {} });
	state.mockRestore();
});

const NEWER = [{ n: 1, text: "No, wait for the red one", sends: true }];

test("the rows the user can see don't change, and send what they say", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	list({ ...suggested("t1", "s2", NEWER), hash: "a2" });
	expect(at.rows("t1")).toHaveLength(3);
	list({ ...ask("t1"), hash: "a2" });
	expect(at.rows("t1")).toHaveLength(3);
	await press(at.box("t1"), digit(1));
	expect(asked).toEqual([{ ...press1, hash: "a2" }]);
});

test("newer answers show for another question, or once the window was hidden", () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	list(suggested("t1", "s2", NEWER));
	Object.defineProperty(document, "visibilityState", {
		configurable: true,
		value: "hidden",
	});
	fireEvent(document, new Event("visibilitychange"));
	Reflect.deleteProperty(document, "visibilityState");
	expect(at.rows("t1")).toHaveLength(1);
	openAnswers(at);
	expect(at.row("t1", 1).textContent).toContain("No, wait");
	expect(at.rows("t1")).toHaveLength(2);
	list({ ...suggested("t1"), id: "next", ask: "And the red one?" });
	expect(at.rows("t1")).toHaveLength(1);
	openAnswers(at);
	expect(at.rows("t1")).toHaveLength(3);
});

test("a refused answer gives way to the newer ones", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	list(suggested("t1", "s2", NEWER));
	expect(at.row("t1", 1).textContent).toContain(YES.text);
	answer = refuse("No");
	await press(at.box("t1"), digit(1));
	fireEvent.keyUp(at.box("t1"), digit(1));
	expect(at.rows("t1")).toHaveLength(1);
	// The key shows them before it sends one.
	await press(at.box("t1"), digit(1));
	expect(asked).toHaveLength(1);
	expect(at.row("t1", 1).textContent).toContain("No, wait");
});

test("a click as the rows come in does nothing, and one after it sends", async () => {
	const at = panes();
	list(ask("t1"));
	await settle();
	list(suggested("t1"));
	openAnswers(at);
	const click = () =>
		act(async () => {
			fireEvent.click(at.row("t1", 1), { detail: 1 });
		});
	await click();
	expect(asked).toEqual([]);
	await settle();
	await click();
	expect(asked).toEqual([press1]);
});

const ALT = { key: "Alt", code: "AltLeft", altKey: true };
const hold = (ms: number) => act(() => Bun.sleep(ms));

test("the answers are open while the user holds ⌥, and not for ⌥ with another key", async () => {
	const at = panes();
	list(suggested("t1"), suggested("t2"));
	expect(at.rows("t1")).toHaveLength(1);
	await press(at.box("t1"), ALT);
	expect(at.rows("t1")).toHaveLength(1);
	await hold(220);
	expect(at.rows("t1")).toHaveLength(3);
	expect(at.rows("t2")).toHaveLength(1);
	fireEvent.keyUp(at.box("t1"), { ...ALT, altKey: false });
	expect(at.rows("t1")).toHaveLength(1);

	await press(at.box("t1"), ALT);
	await press(at.box("t1"), { key: "ArrowLeft", code: "ArrowLeft" });
	await hold(220);
	expect(at.rows("t1")).toHaveLength(1);
	expect(asked).toEqual([]);
});

test("⌥1 before the user could read the answers opens them, and the next one sends", async () => {
	const at = panes();
	list(suggested("t1"));
	await press(at.box("t1"), digit(1));
	expect(asked).toEqual([]);
	expect(at.onKey).not.toHaveBeenCalled();
	expect(at.rows("t1")).toHaveLength(3);
	// The user lets go of both keys to read them.
	fireEvent.keyUp(at.box("t1"), digit(1));
	fireEvent.keyUp(at.box("t1"), { ...ALT, altKey: false });
	expect(at.rows("t1")).toHaveLength(3);
	await press(at.box("t1"), ALT);
	await press(at.box("t1"), digit(1));
	expect(asked).toEqual([press1]);
});

test("Escape closes the answers the user pressed open, and the next one is the terminal's", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	const plainEscape = { key: "Escape", code: "Escape", altKey: false };
	await press(at.box("t1"), plainEscape);
	expect(at.rows("t1")).toHaveLength(1);
	await press(at.box("t1"), { ...plainEscape, repeat: true });
	fireEvent.keyUp(at.box("t1"), plainEscape);
	expect(at.onKey).not.toHaveBeenCalled();
	await press(at.box("t1"), plainEscape);
	expect(at.onKey).toHaveBeenCalledTimes(1);
});

test("a key sends the answer the user can read, also when the same question is asked again with others", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	list({ ...suggested("t1", "s2", NEWER), id: "next" });
	expect(at.row("t1", 1).textContent).toContain(YES.text);
	await press(at.box("t1"), digit(1));
	expect(asked).toEqual([{ ...press1, id: "next" }]);
});

test("letting go of ⌥ keeps no answers open that the pointer has left", async () => {
	const at = panes();
	list(suggested("t1"));
	const count = at
		.pane("t1")
		.querySelector("[data-fleet-more-answers]") as Element;
	fireEvent.pointerEnter(count.parentElement as Element);
	await hold(220);
	fireEvent.pointerLeave(count.parentElement as Element);
	fireEvent.keyUp(at.box("t1"), { ...ALT, altKey: false });
	await hold(200);
	expect(at.rows("t1")).toHaveLength(1);
});

test("answers opened from the keyboard take the focus, and Escape gives it back", async () => {
	const at = panes();
	list(suggested("t1"));
	openAnswers(at);
	expect(document.activeElement?.textContent).toStartWith("⌥1");
	fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
	expect(at.rows("t1")).toHaveLength(1);
	expect(document.activeElement).toBe(
		at.pane("t1").querySelector("[data-fleet-more-answers]"),
	);
});

test("a pointer opens the answers, stays on them, and closes them as it leaves", async () => {
	const at = panes();
	list(suggested("t1"));
	const count = at
		.pane("t1")
		.querySelector("[data-fleet-more-answers]") as Element;
	fireEvent.pointerEnter(count.parentElement as Element);
	await hold(220);
	expect(at.rows("t1")).toHaveLength(3);
	// Over the gap between the count and the answers.
	fireEvent.pointerLeave(count.parentElement as Element);
	await hold(50);
	fireEvent.pointerEnter(count.parentElement as Element);
	await hold(200);
	expect(at.rows("t1")).toHaveLength(3);
	fireEvent.pointerLeave(count.parentElement as Element);
	await hold(200);
	expect(at.rows("t1")).toHaveLength(1);
});

test("the line takes no room, with something to say or nothing, and nothing moves the terminal", async () => {
	const at = panes();
	const line = at.pane("t1").querySelector("[data-fleet-strip]") as Element;
	const { className } = line;
	expect(line.textContent).toBe("");
	const surface = at.box("t1").parentElement as HTMLElement;
	list(suggested("t1"));
	openAnswers(at);
	answer = refuse("The screen changed");
	await press(at.box("t1"), digit(1));
	expect(at.missed("t1")).not.toBeNull();
	expect(at.rows("t1")).toHaveLength(3);
	await press(at.box("t1"), digit(2));
	expect(at.field("t1")).not.toBeNull();
	expect(at.pane("t1").querySelector("[data-fleet-strip]")).toBe(line);
	expect(line.className).toBe(className);
	expect(line.className).toContain("h-0");
	expect(surface.getAttribute("style")).toBeNull();
	expect(animate).not.toHaveBeenCalled();
});

const RULE = "─".repeat(60);
const agentScreen = (input = "❯ ", above: string[] = []) => [
	"⏺ Ship the blue icon?",
	"",
	...above,
	RULE,
	input,
	RULE,
	"  ⏵⏵ bypass permissions on (shift+tab to cycle)",
];
const stateOf = (answer: Element | null) =>
	answer?.getAttribute("data-fleet-prompt-answer");
/** The recommendation in the box of a terminal the user has been in for a while. */
async function inBox(question: FleetAsk = ask("t1")) {
	const at = panes();
	act(() => at.t1.show(agentScreen()));
	at.box("t1").focus();
	list(question);
	expect(at.filled("t1")?.textContent).toStartWith(question.recommendation);
	await settle();
	return at;
}

test("Return sends the recommendation in the agent's box, once", async () => {
	const at = await inBox();
	expect(at.rows("t1")).toEqual([]);
	await press(at.box("t1"), RETURN);
	await press(at.box("t1"), { ...RETURN, repeat: true });
	fireEvent.keyUp(at.box("t1"), RETURN);
	expect(stateOf(at.filled("t1"))).toBe("sending");
	expect(typed).toEqual([["t1", "Yes, ship t1"]]);
	expect(asked).toHaveLength(1);
	expect(at.onKey).not.toHaveBeenCalled();
	for (const spy of Object.values(at.t1.writes)) {
		expect(spy).not.toHaveBeenCalled();
	}
});

test("a second Return while the answer goes in reaches nothing", async () => {
	const at = await inBox();
	later();
	await press(at.box("t1"), RETURN);
	fireEvent.keyUp(at.box("t1"), RETURN);
	await press(at.box("t1"), RETURN);
	expect(asked).toHaveLength(1);
	expect(at.onKey).not.toHaveBeenCalled();
});

test("what the user types takes the recommendation's place, and Return is the terminal's", async () => {
	const at = await inBox();
	act(() => at.t1.emit("n", true));
	expect(at.filled("t1")).toBeNull();
	await press(at.box("t1"), RETURN);
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toEqual([]);
});

test("a Return as the answer comes in, or as the user comes to the terminal, does nothing", async () => {
	const at = panes();
	act(() => at.t1.show(agentScreen()));
	at.box("t1").focus();
	list(ask("t1"));
	await press(at.box("t1"), RETURN);
	fireEvent.keyUp(at.box("t1"), RETURN);
	expect(at.filled("t1")).not.toBeNull();
	await settle();
	act(() => {
		at.box("t2").focus();
		at.box("t1").focus();
	});
	await press(at.box("t1"), RETURN);
	fireEvent.keyUp(at.box("t1"), RETURN);
	expect(asked).toEqual([]);
	expect(at.onKey).not.toHaveBeenCalled();
	await settle();
	await press(at.box("t1"), RETURN);
	expect(asked).toHaveLength(1);
});

test("the agent drawing its box again doesn't hold Return back", async () => {
	const at = await inBox();
	act(() => at.t1.show([]));
	expect(at.filled("t1")).toBeNull();
	act(() => at.t1.show(agentScreen()));
	await press(at.box("t1"), RETURN);
	expect(asked).toHaveLength(1);
});

test.each([
	["a draft from another window", agentScreen("❯ no, the green one")],
	["an agent at work", agentScreen("❯ ", ["✻ Booping… (3s)", ""])],
	["a menu", [RULE, "❯ 1. Yes", "  2. No", RULE]],
	["a shell", ["~/code main", "❯ "]],
])("with %s, the answer is in the line and Return is the terminal's", async (_name, rows) => {
	const at = panes();
	act(() => at.t1.show(rows));
	at.box("t1").focus();
	list(ask("t1"));
	await settle();
	expect(at.filled("t1")).toBeNull();
	expect(at.rows("t1")).toHaveLength(1);
	await press(at.box("t1"), RETURN);
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toEqual([]);
});

test("a screen the user scrolled up has the answer in the line", async () => {
	const at = await inBox();
	at.t1.active.baseY = 5;
	act(() => at.t1.show(agentScreen()));
	expect(at.filled("t1")).toBeNull();
	expect(at.rows("t1")).toHaveLength(1);
});

test("text that reached the box but isn't drawn yet keeps Return the terminal's", async () => {
	const at = await inBox();
	at.t1.show(agentScreen("❯ wait"), false);
	await press(at.box("t1"), RETURN);
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toEqual([]);
});

const DOWN = { key: "ArrowDown", code: "ArrowDown", altKey: false };
const UP = { key: "ArrowUp", code: "ArrowUp", altKey: false };
const RIGHT = { key: "ArrowRight", code: "ArrowRight", altKey: false };
const MORE = { n: 2, text: "Yes, but ask me first", sends: true };
const three = () => suggested("t1", "s1", [YES, MORE]);
/** One whole press of a key. */
const tap = async (box: Element, key: { key: string }) => {
	await press(box, key);
	fireEvent.keyUp(box, key);
};

test("↓ and ↑ swap the answers in the box, and Return sends the one on show", async () => {
	const at = await inBox(three());
	expect(at.filled("t1")?.textContent).toContain("1/3↓");
	expect(at.pane("t1").querySelector("[data-fleet-more-answers]")).toBeNull();
	await tap(at.box("t1"), DOWN);
	expect(at.filled("t1")?.textContent).toStartWith(YES.text);
	expect(at.filled("t1")?.textContent).toContain("2/3↑↓");
	await tap(at.box("t1"), DOWN);
	await tap(at.box("t1"), DOWN);
	expect(at.filled("t1")?.textContent).toStartWith(MORE.text);
	expect(at.filled("t1")?.textContent).toContain("3/3↑");
	await tap(at.box("t1"), UP);
	await tap(at.box("t1"), RETURN);
	expect(typed).toEqual([["t1", YES.text]]);
	expect(asked).toEqual([
		expect.objectContaining({ action: "suggested", n: 1, edited: false }),
	]);
	expect(at.onKey).not.toHaveBeenCalled();
	expect(at.t1.writes.input).not.toHaveBeenCalled();
});

test("↑ over the recommendation is the agent's, but not as one step too many", async () => {
	const at = await inBox(three());
	await tap(at.box("t1"), DOWN);
	await tap(at.box("t1"), UP);
	await tap(at.box("t1"), UP);
	expect(at.onKey).not.toHaveBeenCalled();
	await hold(1_010);
	await press(at.box("t1"), UP);
	expect(at.onKey).toHaveBeenCalledTimes(1);
});

test.each([
	["with no other answers", ask("t1"), DOWN],
	["with ⇧", three(), { ...DOWN, shiftKey: true }],
	["with ⌘", three(), { ...DOWN, metaKey: true }],
])("↓ is the terminal's %s", async (_name, question, key) => {
	const at = await inBox(question);
	await press(at.box("t1"), key);
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(at.filled("t1")?.textContent).toStartWith("Yes, ship t1");
});

test("the arrows are the terminal's once the user has typed", async () => {
	const at = await inBox(three());
	at.t1.show(agentScreen("❯ wait"), false);
	for (const key of [DOWN, UP, RIGHT]) await tap(at.box("t1"), key);
	expect(at.onKey.mock.calls.length).toBeGreaterThanOrEqual(3);
	expect(at.t1.writes.input).not.toHaveBeenCalled();
});

test("→ makes the answer on show the user's own text, and sends nothing", async () => {
	const at = await inBox(three());
	await tap(at.box("t1"), DOWN);
	await tap(at.box("t1"), RIGHT);
	expect(at.t1.writes.input.mock.calls).toEqual([[YES.text, true]]);
	expect(asked).toEqual([]);
	expect(typed).toEqual([]);
	// xterm says so of what it's given.
	act(() => at.t1.emit(YES.text, true));
	expect(at.filled("t1")).toBeNull();
	await tap(at.box("t1"), RETURN);
	expect(asked).toEqual([]);
	expect(at.onKey).toHaveBeenCalled();
});

test("nothing in an answer the user edits presses a key", async () => {
	const at = await inBox({
		...ask("t1"),
		recommendation: "Yes\nand\x1b[A \rthis",
	});
	await tap(at.box("t1"), RIGHT);
	expect(at.t1.writes.input.mock.calls).toEqual([["Yes and [A  this", true]]);
});

test("one that can't be sent as it is becomes the user's text on Return", async () => {
	const at = await inBox(suggested("t1"));
	await tap(at.box("t1"), DOWN);
	await tap(at.box("t1"), DOWN);
	await tap(at.box("t1"), RETURN);
	expect(at.t1.writes.input.mock.calls).toEqual([[TELL.text, true]]);
	expect(asked).toEqual([]);
});

test("⌥2 brings that answer into the box, and the next one sends it", async () => {
	const at = await inBox(three());
	await tap(at.box("t1"), digit(2));
	expect(at.filled("t1")?.textContent).toStartWith(MORE.text);
	expect(asked).toEqual([]);
	await tap(at.box("t1"), digit(2));
	expect(typed).toEqual([["t1", MORE.text]]);
});

test("⌥↩ sends the answer on show too", async () => {
	const at = await inBox(three());
	await tap(at.box("t1"), DOWN);
	await press(at.box("t1"));
	expect(typed).toEqual([["t1", YES.text]]);
});

test("a click on the count goes round the answers, and a ↩ that moved under it sends nothing", async () => {
	const at = await inBox(three());
	const button = (name: string) =>
		at.filled("t1")?.querySelector(name) as Element;
	for (const text of [YES.text, MORE.text, "Yes, ship t1"]) {
		fireEvent.click(button("[data-fleet-next-answer]"), { detail: 1 });
		expect(at.filled("t1")?.textContent).toStartWith(text);
	}
	fireEvent.click(button("button"), { detail: 1 });
	expect(asked).toEqual([]);
});

test("the next question starts at its recommendation, and ↑ there is the agent's at once", async () => {
	const at = await inBox(three());
	await tap(at.box("t1"), DOWN);
	list({ ...three(), id: "question-2", ask: "And the red one?" });
	expect(at.filled("t1")?.textContent).toStartWith("Yes, ship t1");
	await press(at.box("t1"), UP);
	expect(at.onKey).toHaveBeenCalledTimes(1);
});

test("an answer too long for the box opens them all, Return closes them, and the next one sends", async () => {
	const at = await inBox(three());
	// Only the recommendation fits.
	const { prototype } = HTMLElement;
	const own = Object.getOwnPropertyDescriptor(prototype, "offsetHeight");
	Object.defineProperty(prototype, "offsetHeight", {
		configurable: true,
		get(this: HTMLElement) {
			return this.textContent?.startsWith("Yes, ship t1") ? 16 : 900;
		},
	});
	try {
		await tap(at.box("t1"), DOWN);
		expect(at.rows("t1")).toHaveLength(3);
		expect(at.filled("t1")?.textContent).toStartWith("Yes, ship t1");
		await tap(at.box("t1"), DOWN);
		expect(at.rows("t1")).toEqual([]);
		expect(at.onKey).not.toHaveBeenCalled();
		await tap(at.box("t1"), DOWN);
		expect(at.rows("t1")).toHaveLength(3);
		await hold(200);
		await tap(at.box("t1"), RETURN);
		expect(at.rows("t1")).toEqual([]);
		// The user sees the answer again only now.
		await tap(at.box("t1"), RETURN);
		expect(asked).toEqual([]);
		await settle();
		await tap(at.box("t1"), RETURN);
		expect(typed).toEqual([["t1", "Yes, ship t1"]]);
	} finally {
		if (own) Object.defineProperty(prototype, "offsetHeight", own);
	}
});

test("↓ passes an answer too long for the box, and opens them all after the last one", async () => {
	const at = await inBox(three());
	const { prototype } = HTMLElement;
	const own = Object.getOwnPropertyDescriptor(prototype, "offsetHeight");
	Object.defineProperty(prototype, "offsetHeight", {
		configurable: true,
		get(this: HTMLElement) {
			return this.textContent?.startsWith(YES.text) ? 900 : 16;
		},
	});
	try {
		await tap(at.box("t1"), DOWN);
		expect(at.rows("t1")).toHaveLength(3);
		await tap(at.box("t1"), DOWN);
		expect(at.rows("t1")).toEqual([]);
		await tap(at.box("t1"), DOWN);
		expect(at.filled("t1")?.textContent).toStartWith(MORE.text);
		await tap(at.box("t1"), UP);
		expect(at.filled("t1")?.textContent).toStartWith("Yes, ship t1");
		await tap(at.box("t1"), DOWN);
		await tap(at.box("t1"), DOWN);
		expect(at.rows("t1")).toHaveLength(3);
		expect(at.onKey).not.toHaveBeenCalled();
	} finally {
		if (own) Object.defineProperty(prototype, "offsetHeight", own);
	}
});

test.each([
	["→", RIGHT],
	["↓", DOWN],
	["Return", RETURN],
])("%s only closes the answers that one too long opened", async (_name, key) => {
	const at = await inBox(three());
	await settle();
	const box = at.box("t1");
	const { prototype } = HTMLElement;
	const own = Object.getOwnPropertyDescriptor(prototype, "offsetHeight");
	Object.defineProperty(prototype, "offsetHeight", {
		configurable: true,
		get(this: HTMLElement) {
			return this.textContent?.startsWith(YES.text) ? 900 : 16;
		},
	});
	try {
		await tap(box, DOWN);
		expect(at.rows("t1")).toHaveLength(3);
		await hold(200);
		await tap(box, key);
	} finally {
		if (own) Object.defineProperty(prototype, "offsetHeight", own);
	}
	expect(at.rows("t1")).toEqual([]);
	expect(at.filled("t1")?.textContent).toStartWith("Yes, ship t1");
	expect(at.t1.writes.input).not.toHaveBeenCalled();
	expect(asked).toEqual([]);
});

test.each([
	["→", RIGHT],
	["Return", RETURN],
])("%s does nothing with an answer whose question was just replaced", async (_name, key) => {
	const at = await inBox(three());
	await settle();
	act(() => {
		// The key comes before the strip is drawn again.
		list({ ...three(), id: "question-2", ask: "And the red one?" });
		fireEvent.keyDown(at.box("t1"), key);
	});
	expect(at.t1.writes.input).not.toHaveBeenCalled();
	expect(typed).toEqual([]);
	expect(asked).toEqual([]);
});

test("⌥↩ and a click on ↩ send the answer in the box too", async () => {
	const at = await inBox();
	await press(at.box("t1"));
	expect(asked).toHaveLength(1);
	cleanup();
	useFleetAsksStore.setState(useFleetAsksStore.getInitialState(), true);
	const again = await inBox();
	await act(async () => {
		fireEvent.click(again.filled("t1")?.querySelector("button") as Element, {
			detail: 1,
		});
	});
	expect(asked).toHaveLength(2);
});

test("an answer that wasn't sent is in the line, under why", async () => {
	const at = await inBox();
	answer = refuse("The screen changed");
	await press(at.box("t1"), RETURN);
	expect(at.missed("t1")?.textContent).toBe("Not sent: The screen changed");
	expect(at.filled("t1")).toBeNull();
	expect(at.rows("t1")).toHaveLength(1);
});

test.each([
	["⇧↩", { shiftKey: true }],
	["⌘↩", { metaKey: true }],
	["⌃↩", { ctrlKey: true }],
	["an input method's ↩", { keyCode: 229 }],
])("%s stays the terminal's with an answer in the box", async (_name, more) => {
	const at = await inBox();
	await press(at.box("t1"), { ...RETURN, ...more });
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toEqual([]);
});

test("the answer in the box is gray in a terminal without the focus", async () => {
	const at = await inBox();
	expect(at.filled("t1")?.getAttribute("data-fleet-prompt-answer")).toBe(
		"focused",
	);
	act(() => at.box("t2").focus());
	expect(at.filled("t1")?.getAttribute("data-fleet-prompt-answer")).toBe("");
});

test("a Return right after the user scrolls back to the box does nothing", async () => {
	const at = await inBox();
	at.t1.active.baseY = 5;
	act(() => at.t1.show(agentScreen()));
	await hold(200);
	at.t1.active.baseY = 0;
	act(() => at.t1.show(agentScreen()));
	expect(at.filled("t1")).not.toBeNull();
	await press(at.box("t1"), RETURN);
	fireEvent.keyUp(at.box("t1"), RETURN);
	expect(asked).toEqual([]);
	expect(at.onKey).not.toHaveBeenCalled();
	await settle();
	await press(at.box("t1"), RETURN);
	expect(asked).toHaveLength(1);
});

test("Return is the terminal's while an answer from the line goes in", async () => {
	const at = panes();
	list(ask("t1"));
	later();
	await press(at.box("t1"));
	fireEvent.keyUp(at.box("t1"), { key: "Enter" });
	await press(at.box("t1"), RETURN);
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toHaveLength(1);
});

test("an answer too long for the room under the box is in the line, for ⌥↩", async () => {
	paneHeight = -20;
	const at = panes();
	act(() => at.t1.show(agentScreen()));
	at.box("t1").focus();
	list(ask("t1"));
	await settle();
	expect(at.filled("t1")).toBeNull();
	expect(at.rows("t1")).toHaveLength(1);
	await press(at.box("t1"), RETURN);
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toEqual([]);
});

test("a pane that grows to fit the answer doesn't take the next Return", async () => {
	paneHeight = -20;
	const at = panes();
	act(() => at.t1.show(agentScreen()));
	at.box("t1").focus();
	list(ask("t1"));
	await settle();
	paneHeight = 400;
	list({ ...ask("t1"), hash: "a2" });
	expect(at.filled("t1")).not.toBeNull();
	await press(at.box("t1"), RETURN);
	fireEvent.keyUp(at.box("t1"), RETURN);
	expect(asked).toEqual([]);
	await settle();
	await press(at.box("t1"), RETURN);
	expect(asked).toHaveLength(1);
});

test("a Return right after the user comes back from another app does nothing", async () => {
	const at = await inBox();
	act(() => void window.dispatchEvent(new Event("focus")));
	await press(at.box("t1"), RETURN);
	expect(asked).toEqual([]);
	expect(at.onKey).not.toHaveBeenCalled();
});

test("an agent whose spinner has scrolled off a short pane is still at work", async () => {
	const at = panes();
	Object.assign(at.t1.active, { baseY: 2, viewportY: 2 });
	act(() =>
		at.t1.show(["✻ Booping… (3s)", "  ⎿  ☐ One", ...agentScreen().slice(2)]),
	);
	at.box("t1").focus();
	list(ask("t1"));
	await settle();
	expect(at.filled("t1")).toBeNull();
	await press(at.box("t1"), RETURN);
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toEqual([]);
});

test("a click where ↩ has just come into view sends nothing", async () => {
	const at = await inBox();
	at.t1.active.baseY = 5;
	act(() => at.t1.show(agentScreen()));
	await hold(200);
	at.t1.active.baseY = 0;
	act(() => at.t1.show(agentScreen()));
	const click = () =>
		act(async () => {
			fireEvent.click(at.filled("t1")?.querySelector("button") as Element, {
				detail: 1,
			});
		});
	await click();
	expect(asked).toEqual([]);
	await settle();
	await click();
	expect(asked).toHaveLength(1);
});

test("a Return late in a slow send is for what the agent shows by then", async () => {
	const at = await inBox();
	later();
	await press(at.box("t1"), RETURN);
	fireEvent.keyUp(at.box("t1"), RETURN);
	await hold(1_050);
	await press(at.box("t1"), RETURN);
	expect(at.onKey).toHaveBeenCalledTimes(1);
	expect(asked).toHaveLength(1);
});

test("the answer is in the box again once the user erases what the user typed", async () => {
	const at = await inBox();
	act(() => at.t1.emit("n", true));
	act(() => at.t1.show(agentScreen("❯ n")));
	expect(at.filled("t1")).toBeNull();
	expect(at.rows("t1")).toEqual([]);
	act(() => at.t1.emit("\x7f", true));
	expect(at.filled("t1")).toBeNull();
	act(() => at.t1.show(agentScreen()));
	expect(at.filled("t1")).not.toBeNull();
	// The user held ⌫ a little longer.
	act(() => at.t1.emit("\x7f", true));
	expect(at.filled("t1")).not.toBeNull();
	await press(at.box("t1"), RETURN);
	fireEvent.keyUp(at.box("t1"), RETURN);
	expect(asked).toEqual([]);
	expect(at.onKey).not.toHaveBeenCalled();
	await settle();
	await press(at.box("t1"), RETURN);
	expect(asked).toHaveLength(1);
});

test("text the user erased before it was drawn brings the answer back", async () => {
	const at = await inBox();
	act(() => at.t1.emit("n", true));
	expect(at.filled("t1")).toBeNull();
	act(() => at.t1.emit("\x7f", true));
	expect(at.filled("t1")).not.toBeNull();
	await press(at.box("t1"), RETURN);
	expect(asked).toEqual([]);
	expect(at.onKey).not.toHaveBeenCalled();
});

test("a ⌃V that brought no image gives the answer back in time, with nothing drawn", async () => {
	const at = await inBox();
	const clock = spyOn(Date, "now").mockReturnValue(Date.now() - 9_900);
	act(() => at.t1.emit("\x16", true));
	clock.mockRestore();
	act(() => at.t1.emit("a", true));
	act(() => at.t1.emit("\x7f", true));
	expect(at.filled("t1")).toBeNull();
	await hold(250);
	expect(at.filled("t1")).not.toBeNull();
});

test("the answer stays away after a message the user sent, though the box is empty", async () => {
	const at = await inBox();
	act(() => at.t1.emit("no", true));
	act(() => at.t1.show(agentScreen("❯ no")));
	act(() => at.t1.emit("\r", true));
	act(() => at.t1.show(agentScreen()));
	expect(at.filled("t1")).toBeNull();
	expect(at.rows("t1")).toEqual([]);
});

/** A pane whose chat view is over the terminal, with its message box. */
function ChatPane({ terminal, waits }: { terminal: Terminal; waits: boolean }) {
	const surface = useRef<HTMLDivElement>(null);
	const field = useRef<HTMLTextAreaElement>(null);
	const [chatField, setChatField] = useState<HTMLElement | null>(null);
	return (
		<div data-testid="t1" data-theme-surface="chat">
			<div ref={surface} inert />
			<div ref={setChatField} data-chat-box-room="">
				<textarea
					aria-label="message"
					onKeyDown={(event) => chatKey(event.nativeEvent)}
				/>
			</div>
			<FleetSuggestionStrip
				hostId="h1"
				workspaceId="w1"
				terminalId="t1"
				terminal={terminal}
				surfaceRef={surface}
				fieldRef={field}
				typeAnswer={async (ask, pick) => {
					typed.push([ask.terminal, pick.text]);
					return typeIt();
				}}
				isCovered
				chatField={waits ? chatField : null}
			/>
		</div>
	);
}
const chatKey = mock((_event: KeyboardEvent) => {});
const landed = (terminal: string) =>
	useFleetAsksStore.getState().landed.get(terminal);
/** A chat the user has been in for a while, whose agent asked. */
async function chat(question: FleetAsk = ask("t1")) {
	chatKey.mockReset();
	draftOf("t1").textStore.set("");
	const { terminal } = fakeTerminal();
	const app = (waits = true) => (
		<StoryElectronTrpcProvider
			answers={{
				"window.askFleetLaunch": (input) => {
					asked.push(input);
					return answer();
				},
			}}
		>
			<ChatPane terminal={terminal} waits={waits} />
		</StoryElectronTrpcProvider>
	);
	const view = render(app());
	const box = view.getByLabelText("message");
	box.focus();
	list(question);
	await settle();
	return {
		box,
		write: (text: string) => act(() => draftOf("t1").textStore.set(text)),
		agent: (waits: boolean) => view.rerender(app(waits)),
		filled: () =>
			box.parentElement?.querySelector("[data-fleet-prompt-answer]") ?? null,
		rows: () =>
			view.getByTestId("t1").querySelectorAll("[data-fleet-suggestion]").length,
	};
}

test("a typed answer goes from the message box to the chat at once", async () => {
	const at = await chat();
	typeIt = async () => ({
		isSent: true,
		typed: { text: "Go ahead", after: 1 },
	});
	fireEvent.keyDown(at.box, { key: "Enter" });
	await settle();
	expect(landed("t1")).toMatchObject({ text: "Go ahead", after: 1 });
	expect(at.filled()).toBeNull();
});

test("one that may not have arrived isn't shown in the chat", async () => {
	const at = await chat();
	typeIt = async () => ({ isSent: false, why: null, uncertain: true });
	fireEvent.keyDown(at.box, { key: "Enter" });
	await settle();
	expect(typed).toHaveLength(1);
	expect(landed("t1")).toBeUndefined();
});

test("in the chat, Return on an empty message sends the recommendation once", async () => {
	const at = await chat();
	expect(at.filled()?.textContent).toStartWith("Yes, ship t1");
	expect(at.filled()?.getAttribute("data-fleet-prompt-answer")).toBe("focused");
	expect(at.rows()).toBe(0);
	later();
	await press(at.box, RETURN);
	fireEvent.keyUp(at.box, RETURN);
	await press(at.box, RETURN);
	expect(typed).toEqual([["t1", "Yes, ship t1"]]);
	expect(asked).toHaveLength(1);
	expect(at.filled()?.textContent).toBe("Yes, ship t1Sending");
	expect(chatKey).not.toHaveBeenCalled();
	at.agent(false);
	expect(at.filled()).toBeNull();
});

test("in the chat, a Return that finds the keyboard outside the box sends once the user has seen the answer", async () => {
	const at = await chat();
	const comeBack = (since: number) =>
		act(() => {
			at.box.blur();
			focusSince(since, () => at.box.focus());
		});
	comeBack(performance.now());
	await tap(at.box, RETURN);
	expect(asked).toEqual([]);
	comeBack(performance.now() - 600);
	await tap(at.box, RETURN);
	expect(typed).toEqual([["t1", "Yes, ship t1"]]);
});

test("in the chat, what the user writes takes its place until the user erases it", async () => {
	const at = await chat();
	at.write("n");
	expect(at.filled()).toBeNull();
	expect(at.rows()).toBe(0);
	await press(at.box, RETURN);
	fireEvent.keyUp(at.box, RETURN);
	expect(chatKey).toHaveBeenCalledTimes(1);
	await hold(200);
	at.write("");
	expect(at.filled()).not.toBeNull();
	await press(at.box, RETURN);
	fireEvent.keyUp(at.box, RETURN);
	expect(asked).toEqual([]);
	await settle();
	await press(at.box, RETURN);
	expect(asked).toHaveLength(1);
});

test("in the chat, a message on its way keeps the recommendation out of the empty box", async () => {
	const at = await chat();
	at.write("no");
	let settleSend = () => {};
	act(() => {
		draftOf("t1").textStore.set("");
		settleSend = sendingDraft("t1");
	});
	expect(at.filled()).toBeNull();
	await press(at.box, RETURN);
	expect(asked).toEqual([]);
	act(() => settleSend());
	expect(at.filled()).not.toBeNull();
});

test("in the chat, Escape closes the answers that one too long opened", async () => {
	const at = await chat(three());
	Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
		configurable: true,
		get(this: HTMLElement) {
			return this.textContent?.startsWith(YES.text) ? 900 : 16;
		},
	});
	try {
		await tap(at.box, DOWN);
		expect(at.rows()).toBe(3);
		await tap(at.box, { key: "Escape", altKey: false } as { key: string });
		expect(at.rows()).toBe(0);
		expect(chatKey).not.toHaveBeenCalled();
		expect(at.filled()?.textContent).toStartWith("Yes, ship t1");
	} finally {
		Reflect.deleteProperty(HTMLElement.prototype, "scrollHeight");
	}
});

test("a question that finds a message begun in the chat is in the line", async () => {
	const at = await chat();
	list();
	at.write("something else");
	list({ ...ask("t1"), id: "question-2", ask: "And the red one?" });
	expect(at.filled()).toBeNull();
	expect(at.rows()).toBe(1);
});

test("in the chat, an agent at work has no recommendation in its box", async () => {
	const at = await chat();
	at.agent(false);
	expect(at.filled()).toBeNull();
	await press(at.box, RETURN);
	expect(chatKey).toHaveBeenCalledTimes(1);
	expect(asked).toEqual([]);
});

test("in the chat, ↓ swaps the answers, and → puts one in the message", async () => {
	const at = await chat(three());
	await tap(at.box, DOWN);
	expect(at.filled()?.textContent).toStartWith(YES.text);
	await tap(at.box, RIGHT);
	expect(draftOf("t1").textStore.get()).toBe(YES.text);
	expect(at.filled()).toBeNull();
	await press(at.box, DOWN);
	expect(chatKey).toHaveBeenCalled();
	// Erased, the same answer is back.
	at.write("");
	expect(at.filled()?.textContent).toStartWith(YES.text);
	await settle();
	await tap(at.box, RETURN);
	expect(typed).toEqual([["t1", YES.text]]);
});

test("in the chat, ⌥↩ and the answers' keys stay the message box's", async () => {
	const at = await chat(suggested("t1"));
	await press(at.box);
	await press(at.box, digit(1));
	expect(chatKey).toHaveBeenCalledTimes(2);
	expect(asked).toEqual([]);
});

test("Return sends the recommendation in Codex's box", async () => {
	const at = panes();
	const rows = [
		"• Ship it?",
		"",
		"› Ask Codex to do anything",
		"",
		"  GPT · Context 11% used",
	];
	act(() => at.t1.show(rows));
	at.box("t1").focus();
	list(ask("t1"));
	await settle();
	expect(at.filled("t1")?.textContent).toStartWith("Yes, ship t1");
	await press(at.box("t1"), RETURN);
	expect(asked).toHaveLength(1);
	expect(at.onKey).not.toHaveBeenCalled();
});

test("in the chat, an answer that a short pane cuts off is in the line until the pane grows", async () => {
	const at = await chat();
	const pane = at.box.closest("[data-theme-surface]") as HTMLElement;
	const room = at.box.closest("[data-chat-box-room]") as HTMLElement;
	let height = 40;
	for (const element of [pane, room]) {
		Object.defineProperty(element, "clientHeight", { get: () => height });
	}
	Object.defineProperty(room, "scrollHeight", { get: () => 60 });
	at.agent(true);
	expect(at.filled()).toBeNull();
	expect(at.rows()).toBe(1);
	await press(at.box, RETURN);
	fireEvent.keyUp(at.box, RETURN);
	expect(asked).toEqual([]);
	// The user didn't type over what is in the line.
	at.write("no");
	expect(at.rows()).toBe(1);
	at.write("");
	height = 80;
	at.agent(true);
	expect(at.filled()).not.toBeNull();
	expect(at.rows()).toBe(0);
});

const SENT = { op: "answer", sent: true, why: null, uncertain: false } as const;

test("the answer the user sent stays in the box until the agent starts", async () => {
	const at = await inBox();
	const reply = later();
	await press(at.box("t1"), RETURN);
	expect(at.filled("t1")?.textContent).toBe("Yes, ship t1Sending");
	expect(at.filled("t1")?.querySelector("button")).toBeNull();
	await hold(1050);
	expect(at.pane("t1").querySelector("[data-fleet-sending]")).toBeNull();
	await reply(SENT);
	expect(stateOf(at.filled("t1"))).toBe("sending");
	act(() => at.t1.show(agentScreen("❯ Go with your recommendation.")));
	expect(at.filled("t1")).toBeNull();
	act(() => at.t1.show(agentScreen()));
	expect(at.filled("t1")).toBeNull();
});

test("a sent answer that the pane has no more room for is in the line", async () => {
	const at = await chat();
	const reply = later();
	await press(at.box, RETURN);
	expect(stateOf(at.filled())).toBe("sending");
	const room = at.box.closest("[data-chat-box-room]") as HTMLElement;
	Object.defineProperty(room, "clientHeight", { get: () => 40 });
	Object.defineProperty(room, "scrollHeight", { get: () => 60 });
	at.agent(true);
	expect(at.filled()).toBeNull();
	await hold(1050);
	const sending = () =>
		at.box.closest("[data-testid]")?.querySelector("[data-fleet-sending]");
	expect(sending()?.textContent).toBe("Sending");
	await reply(SENT);
	expect(sending()).toBeNull();
});

test("one too long for the box, picked from the open list, is on its way in the line", async () => {
	const at = await inBox(three());
	const { prototype } = HTMLElement;
	const own = Object.getOwnPropertyDescriptor(prototype, "offsetHeight");
	Object.defineProperty(prototype, "offsetHeight", {
		configurable: true,
		get(this: HTMLElement) {
			return this.textContent?.startsWith(MORE.text) ? 900 : 16;
		},
	});
	try {
		const reply = later();
		await tap(at.box("t1"), DOWN);
		await tap(at.box("t1"), DOWN);
		expect(at.rows("t1")).toHaveLength(3);
		await hold(520);
		await act(async () => {
			fireEvent.click(at.row("t1", 2), { detail: 1 });
		});
		expect(typed).toEqual([["t1", MORE.text]]);
		expect(at.filled("t1")).toBeNull();
		await hold(1050);
		const sending = () => at.pane("t1").querySelector("[data-fleet-sending]");
		expect(sending()?.textContent).toBe("Sending");
		await reply(SENT);
		expect(sending()).toBeNull();
	} finally {
		if (own) Object.defineProperty(prototype, "offsetHeight", own);
	}
});

test("a quick agent's empty box doesn't get the sent answer back", async () => {
	const at = await inBox();
	const reply = later();
	await press(at.box("t1"), RETURN);
	act(() => at.t1.show(["✻ Thinking"]));
	act(() => at.t1.show(agentScreen()));
	expect(at.filled("t1")).toBeNull();
	await hold(1050);
	expect(at.pane("t1").querySelector("[data-fleet-sending]")).toBeNull();
	await reply(SENT);
	expect(at.filled("t1")).toBeNull();
});

test("the answer the user sent leaves the box soon after it's in", async () => {
	const at = await inBox();
	await press(at.box("t1"), RETURN);
	expect(stateOf(at.filled("t1"))).toBe("sending");
	await hold(1050);
	expect(at.filled("t1")).toBeNull();
});

test("what the user types while an answer is on its way hides it", async () => {
	const at = await inBox();
	const reply = later();
	await press(at.box("t1"), RETURN);
	act(() => at.t1.emit("n", true));
	expect(at.filled("t1")).toBeNull();
	await reply(SENT);
	expect(at.filled("t1")).toBeNull();
});

test("an answer that wasn't sent isn't in the box as if it were", async () => {
	const at = await inBox();
	const reply = later();
	await press(at.box("t1"), RETURN);
	await reply({ ...SENT, sent: false, why: "The agent moved on" });
	expect(at.filled("t1")).toBeNull();
	expect(at.missed("t1")).not.toBeNull();
	act(() => useFleetAsksStore.getState().dismiss("h1|w1|t1"));
	list();
	expect(at.filled("t1")).toBeNull();
});

test("with no box on the screen, the line says that a slow answer is on its way", async () => {
	const at = panes();
	act(() => at.t1.show(["⏺ Ship the blue icon?"]));
	list(ask("t1"));
	const reply = later();
	await press(at.box("t1"));
	const sending = () => at.pane("t1").querySelector("[data-fleet-sending]");
	expect(asked).toHaveLength(1);
	expect(sending()).toBeNull();
	await hold(1050);
	expect(sending()?.textContent).toBe("Sending");
	await reply(SENT);
	expect(sending()).toBeNull();
});
