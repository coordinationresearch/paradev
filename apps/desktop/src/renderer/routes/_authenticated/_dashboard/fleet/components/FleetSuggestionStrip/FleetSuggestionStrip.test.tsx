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
import { useRef } from "react";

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
const { FleetSuggestionStrip } = await import("./FleetSuggestionStrip");

const ask = (terminal: string): FleetAsk => ({
	hostId: "h1",
	workspace: "w1",
	terminal,
	id: `question-${terminal}`,
	hash: "a1",
	ask: "Ship the blue icon?",
	recommendation: `Yes, ship ${terminal}`,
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
			onData: on(data),
			_core: { coreService: { onUserInput: on(user) } },
		} as unknown as Terminal,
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
	return (
		<div data-testid={id}>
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
			/>
		</div>
	);
}

let answer: () => FleetLaunchReply | null | Promise<FleetLaunchReply | null>;
let asked: unknown[];
const toasts = {
	error: spyOn(toast, "error"),
	warning: spyOn(toast, "warning"),
};

beforeEach(() => {
	useFleetAsksStore.setState(useFleetAsksStore.getInitialState(), true);
	asked = [];
	answer = () => ({ op: "answer", sent: true, why: null, uncertain: false });
	for (const spy of Object.values(toasts)) {
		spy.mockReset();
		spy.mockImplementation(() => "");
	}
});
afterEach(cleanup);
afterAll(async () => {
	for (const spy of Object.values(toasts)) spy.mockRestore();
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

function panes(hostId: string | null = "h1") {
	const fakes = { t1: fakeTerminal(), t2: fakeTerminal() };
	const onKey = mock((_event: KeyboardEvent) => {});
	const view = render(
		<StoryElectronTrpcProvider
			answers={{
				"window.askFleetLaunch": (input) => {
					asked.push(input);
					return answer();
				},
			}}
		>
			<Pane
				id="t1"
				hostId={hostId}
				terminal={fakes.t1.terminal}
				onKey={onKey}
			/>
			<Pane
				id="t2"
				hostId={hostId}
				terminal={fakes.t2.terminal}
				onKey={onKey}
			/>
		</StoryElectronTrpcProvider>,
	);
	return {
		...fakes,
		onKey,
		strip: (id: string) =>
			view.getByTestId(id).querySelector("[data-fleet-suggestion]"),
		box: (id: string) => view.getByLabelText(id),
	};
}

const list = (...asks: FleetAsk[]) =>
	act(() => useFleetAsksStore.getState().setAsks(asks));
const TAKE = { key: "Enter", altKey: true };
const press = (box: Element, more = {}) =>
	act(async () => {
		fireEvent.keyDown(box, { ...TAKE, ...more });
	});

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

test("a click sends once and leaves the focus where it was", async () => {
	const at = panes();
	list(ask("t1"));
	const strip = at.strip("t1") as Element;
	answer = () => new Promise(() => {});
	expect(fireEvent.mouseDown(strip)).toBe(false);
	await act(async () => {
		fireEvent.click(strip);
		fireEvent.click(strip);
	});
	await press(at.box("t1"));
	expect(asked).toHaveLength(1);
	expect(at.onKey).not.toHaveBeenCalled();
	// Still there: going now would resize the terminal while it's checked.
	expect(at.strip("t1")?.textContent).toContain("sending…");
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

test("a refusal says why and can be pressed again", async () => {
	const at = panes();
	list(ask("t1"));
	const why = "There's a draft in the box";
	answer = () => ({ op: "answer", sent: false, why, uncertain: false });
	await press(at.box("t1"));
	expect(toasts.error.mock.calls[0]?.[1]).toEqual({ description: why });
	expect(at.strip("t1")).not.toBeNull();
	await press(at.box("t1"));
	expect(asked).toHaveLength(2);
});

test("a launcher that isn't there sent nothing", async () => {
	const at = panes();
	list(ask("t1"));
	answer = () => null;
	await press(at.box("t1"));
	expect(toasts.error).toHaveBeenCalledTimes(1);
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
	expect(toasts.warning).toHaveBeenCalledTimes(1);
	list(ask("t1"));
	expect(at.strip("t1")).toBeNull();
	await press(at.box("t1"));
	expect(asked).toHaveLength(1);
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
