import {
	afterAll,
	afterEach,
	beforeEach,
	expect,
	jest,
	mock,
	spyOn,
	test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { Terminal } from "@xterm/xterm";
import type { FleetAction } from "main/lib/fleet-actions";
import type { FleetAsk } from "main/lib/fleet-asks";
import { useRef, useState } from "react";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { WaitingMessage } from "shared/types/waiting-messages";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { act, cleanup, fireEvent, render } = await import(
	"@testing-library/react"
);
const { createWorkspaceStore, TabVisibilityContext } = await import(
	"@superset/panes"
);
const { toast } = await import("@superset/ui/sonner");
const { StoryElectronTrpcProvider } = await import(
	"renderer/lib/storybook/StoryElectronTrpcProvider"
);
const { useFleetActionsStore } = await import("../../utils/fleetActions");
const { useFleetAsksStore } = await import("../../utils/fleetAsks");
const { useWaitingMessagesStore } = await import("../../utils/waitingMessages");
const { FleetOpenFooter } = await import("../FleetOpenFooter");
const { FleetSuggestionStrip } = await import("../FleetSuggestionStrip");

const ACTION: FleetAction = {
	hostId: "h1",
	workspaceId: "w1",
	id: "7",
	label: "Read the notes",
	terminal: "t1",
};
const ASK: FleetAsk = {
	hostId: "h1",
	workspace: "w1",
	terminal: "t1",
	id: "question",
	hash: "a1",
	ask: "Ship the blue icon?",
	recommendation: "Yes",
};
const ROW = "[data-fleet-action]";

const none = () => ({ dispose: () => {} });
const focus = mock();
const terminal = {
	focus,
	buffer: { active: { viewportY: 0, baseY: 0 } },
	onScroll: none,
	onWriteParsed: none,
	onResize: none,
	onRender: none,
	onData: none,
	options: { theme: {} },
	_core: { coreService: { onUserInput: none } },
} as unknown as Terminal;

interface PaneProps {
	id: string;
	hostId?: string | null;
	terminalId?: string;
	isInFront?: boolean;
	area?: string;
	/** The chat view is over the terminal. */
	isChat?: boolean;
}

function Pane({
	id,
	hostId = "h1",
	terminalId = id,
	isInFront = true,
	area = "center",
	isChat = false,
}: PaneProps) {
	const surface = useRef<HTMLDivElement>(null);
	const [pillSlot, setPillSlot] = useState<HTMLElement | null>(null);
	const field = useRef<HTMLTextAreaElement>(null);
	return (
		<TabVisibilityContext value={isInFront}>
			<div data-testid={id} data-pane-area={area} inert={!isInFront}>
				<div>
					<div ref={surface} className="xterm" inert={isChat}>
						<textarea aria-label={id} />
					</div>
				</div>
				<div ref={setPillSlot} />
				<FleetSuggestionStrip
					hostId={hostId}
					workspaceId="w1"
					terminalId={terminalId}
					terminal={terminal}
					surfaceRef={surface}
					fieldRef={field}
					typeAnswer={async () => null}
					isCovered={isChat}
					pillSlot={pillSlot}
				/>
			</div>
		</TabVisibilityContext>
	);
}

/** The Mac the page's workspace is on. */
let pageHost: string | null;
/** Whether the right pane is expanded over the center. */
let isCenterInert: boolean;
let answer: () => unknown;
let asked: unknown[];
const error = spyOn(toast, "error");

const resetStores = () => {
	useFleetActionsStore.setState(useFleetActionsStore.getInitialState(), true);
	useFleetAsksStore.setState(useFleetAsksStore.getInitialState(), true);
	useWaitingMessagesStore.setState({ messages: {} });
};

beforeEach(() => {
	jest.useFakeTimers();
	resetStores();
	HTMLElement.prototype.animate = mock();
	pageHost = "h1";
	isCenterInert = false;
	asked = [];
	answer = () => ({ op: "open-action", opened: true });
	focus.mockReset();
	error.mockReset();
	error.mockImplementation(() => "");
});
afterEach(() => {
	cleanup();
	resetStores();
	jest.useRealTimers();
});
afterAll(async () => {
	error.mockRestore();
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

function workspace(...panes: PaneProps[]) {
	const store = createWorkspaceStore<PaneViewerData>();
	const app = (shown: PaneProps[]) => (
		<StoryElectronTrpcProvider
			answers={{
				"window.askFleetLaunch": (input) => {
					asked.push(input);
					return answer();
				},
			}}
		>
			{shown.map((pane) => (
				<Pane key={pane.id} {...pane} />
			))}
			<div data-testid="footer" data-pane-area="center" inert={isCenterInert}>
				<FleetOpenFooter
					workspace={{ id: "w1", hostId: pageHost }}
					store={store}
				/>
			</div>
		</StoryElectronTrpcProvider>
	);
	const view = render(app(panes));
	return {
		show: (...shown: PaneProps[]) => act(async () => view.rerender(app(shown))),
		pane: (id: string) => view.getByTestId(id),
		/** Every place that draws the row now. */
		places: () =>
			[...view.container.querySelectorAll(ROW)].map((row) =>
				row.closest("[data-testid]")?.getAttribute("data-testid"),
			),
		row: () => view.container.querySelector(ROW) as Element,
		toggle: () => view.container.querySelector("[data-fleet-action-list]"),
		lines: () => [
			...view.container.querySelectorAll<HTMLElement>(
				"[data-fleet-action-line]",
			),
		],
		answers: (id: string) =>
			[...view.getByTestId(id).querySelectorAll("[data-fleet-suggestion]")].map(
				(row) => row.getAttribute("data-fleet-suggestion"),
			),
		store,
	};
}

/** The footer has the row while no terminal on show can: this one's Mac isn't known yet. */
const paneFor = (terminal: string | undefined): PaneProps => ({
	id: "t1",
	hostId: terminal ? "h1" : null,
});

const board = (...actions: Partial<FleetAction>[]) =>
	act(() =>
		useFleetActionsStore
			.getState()
			.setActions(actions.map((action) => ({ ...ACTION, ...action }))),
	);
const prepare = (action: Partial<FleetAction> = {}) => board(action);
const ask = () => act(() => useFleetAsksStore.getState().setAsks([ASK]));
const pass = (ms = 500) => act(() => void jest.advanceTimersByTime(ms));
/** The launcher's answer comes over a few turns of the event loop. */
const click = async (row: Element, detail = 0) => {
	jest.useRealTimers();
	fireEvent.click(row, { detail });
	await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
};

test("the row shows with no question, and goes when the session clears it", () => {
	const at = workspace({ id: "t1" });
	expect(at.places()).toEqual([]);
	prepare();
	expect(at.places()).toEqual(["t1"]);
	expect(at.row().textContent).toBe("⌃⌥OOpenRead the notes");
	board();
	expect(at.places()).toEqual([]);
});

test("a waiting message or a draft hides the answers and leaves the row", () => {
	const at = workspace({ id: "t1" });
	const answers = () => at.pane("t1").querySelector("[data-fleet-suggestion]");
	const wait = (messages: Record<string, WaitingMessage>) =>
		act(() => useWaitingMessagesStore.setState({ messages }));
	prepare();
	ask();
	expect(
		at.row().compareDocumentPosition(answers() as Element) &
			Node.DOCUMENT_POSITION_FOLLOWING,
	).toBeTruthy();
	wait({
		t1: {
			terminalId: "t1",
			workspaceId: "w1",
			hostId: "h1",
			sessionId: "s1",
			text: "x",
			status: "writing",
			read: null,
			rev: 1,
			changedAt: 1,
		},
	});
	expect(answers()).toBeNull();
	expect(at.places()).toEqual(["t1"]);
	wait({});
	expect(answers()).not.toBeNull();

	act(() => useFleetAsksStore.getState().typed("h1|w1|t1", "n"));
	expect(answers()).toBeNull();
	expect(at.places()).toEqual(["t1"]);
});

test("the chat view over a terminal keeps the row in its corner, and a tab the user left doesn't", async () => {
	const at = workspace({ id: "t1" });
	prepare();
	pass();
	await at.show({ id: "t1", isChat: true });
	expect(at.places()).toEqual(["t1"]);
	await at.show({ id: "t1" });
	expect(at.places()).toEqual(["t1"]);
	await at.show({ id: "t1", isChat: true, isInFront: false });
	expect(at.places()).toEqual(["footer"]);
});

test("another terminal takes the row as its tab comes in front, and a page's is the footer's", async () => {
	const at = workspace({ id: "t1" }, { id: "t2", isInFront: false });
	prepare();
	expect(at.places()).toEqual(["t1"]);
	await at.show({ id: "t1", isInFront: false }, { id: "t2" });
	expect(at.places()).toEqual(["t2"]);
	prepare({ id: "8" });
	expect(at.places()).toEqual(["t2"]);
	await at.show({ id: "t1" }, { id: "t2", isInFront: false });
	expect(at.places()).toEqual(["t1"]);
	await at.show({ id: "t1", isInFront: false });
	expect(at.places()).toEqual(["footer"]);
});

test("the footer waits for a terminal that attaches as its action arrives", async () => {
	const at = workspace();
	prepare();
	pass(499);
	expect(at.places()).toEqual([]);
	await at.show({ id: "t1" });
	pass(5_000);
	expect(at.places()).toEqual(["t1"]);

	board();
	await at.show();
	prepare({ id: "8" });
	pass(499);
	expect(at.places()).toEqual([]);
	pass(1);
	expect(at.places()).toEqual(["footer"]);
});

test("two Macs with one workspace ID each have their own row", async () => {
	const at = workspace({ id: "t1" }, { id: "far", hostId: "h2" });
	const near = { terminal: undefined, label: "Near" };
	const far = { hostId: "h2", terminal: "far", label: "Far" };
	board(near, far);
	expect(at.places()).toEqual(["t1", "far"]);
	const nearRow = at.pane("t1").querySelector(ROW) as Element;
	expect(nearRow.textContent).toContain("Near");
	await click(nearRow);
	expect(asked).toEqual([
		{ op: "open-action", hostId: "h1", workspace: "w1", id: "7" },
	]);
});

test.each([
	["isn't known", null],
	["is a cloud workspace's stand-in", "w1"],
])("a page whose Mac %s has a row only while one Mac has the workspace", (_, host) => {
	pageHost = host;
	const at = workspace();
	const far = { hostId: "h2", terminal: undefined, label: "Far" };
	board({ terminal: undefined }, far);
	pass();
	expect(at.places()).toEqual([]);
	board({ terminal: undefined, isDone: true }, far);
	pass();
	expect(at.places()).toEqual(["footer"]);
	expect(at.row().textContent).toBe("⌃⌥OOpenFar");
});

test.each([
	["strip", "t1"],
	["footer", undefined],
])("the row in the %s has no key hint while another Mac has the workspace too", (_, terminal) => {
	const at = workspace(paneFor(terminal));
	board({ terminal }, { hostId: "h2" });
	pass();
	expect(at.row().textContent).toBe("OpenRead the notes");
	expect(at.row().hasAttribute("aria-keyshortcuts")).toBe(false);
	board({ terminal }, { hostId: "h2", isDone: true });
	expect(at.row().textContent).toBe("⌃⌥OOpenRead the notes");
	expect(at.row().hasAttribute("aria-keyshortcuts")).toBe(true);
});

const TWO_MACS = [
	{ terminal: undefined },
	{ hostId: "h2", terminal: undefined },
];

test("a press held as the page moves to another Mac's item with the same ID opens nothing", async () => {
	const at = workspace(paneFor(undefined));
	board(...TWO_MACS);
	pass();
	const pressed = at.row() as HTMLElement;
	pressed.focus();
	fireEvent.keyDown(pressed, { key: " ", code: "Space" });
	pageHost = "h2";
	await at.show(paneFor(undefined));
	pass();
	await click(pressed);
	expect(asked).toEqual([]);
	await click(at.row());
	expect(asked).toEqual([
		{ op: "open-action", hostId: "h2", workspace: "w1", id: "7" },
	]);
});

test("a click as the row changes to another Mac's item with the same ID opens nothing", async () => {
	const now = spyOn(performance, "now");
	try {
		now.mockReturnValue(10_000);
		const at = workspace(paneFor(undefined));
		board(...TWO_MACS);
		pass();
		now.mockReturnValue(20_000);
		pageHost = "h2";
		await at.show(paneFor(undefined));
		pass();
		now.mockReturnValue(20_499);
		await click(at.row(), 1);
		expect(asked).toEqual([]);
		now.mockReturnValue(20_500);
		await click(at.row(), 1);
		expect(asked).toHaveLength(1);
	} finally {
		now.mockRestore();
	}
});

test("an action with no terminal goes under one on show, or in the footer after a moment", async () => {
	const at = workspace({ id: "t1" });
	prepare({ terminal: undefined });
	expect(at.places()).toEqual(["t1"]);
	board();
	await at.show();
	prepare({ terminal: undefined, id: "8" });
	expect(at.places()).toEqual([]);
	pass();
	expect(at.places()).toEqual(["footer"]);
});

test("a split draws it once, also with the same terminal on both sides", async () => {
	const at = workspace({ id: "t2" }, { id: "t1" });
	prepare();
	pass();
	expect(at.places()).toEqual(["t1"]);
	await at.show({ id: "t1" }, { id: "copy", terminalId: "t1" });
	expect(at.places()).toEqual(["t1"]);
	await at.show({ id: "copy", terminalId: "t1" });
	expect(at.places()).toEqual(["copy"]);
});

test.each([
	["strip", "t1"],
	["footer", undefined],
])("a press in the %s asks the launcher to open it, once at a time", async (_, terminal) => {
	const at = workspace(paneFor(terminal));
	prepare({ terminal });
	pass();
	const { promise, resolve } = Promise.withResolvers<unknown>();
	answer = () => promise;
	expect(fireEvent.mouseDown(at.row())).toBe(false);
	await click(at.row());
	await click(at.row());
	expect(asked).toEqual([
		{ op: "open-action", hostId: "h1", workspace: "w1", id: "7" },
	]);
	resolve(null);
	expect(error).not.toHaveBeenCalled();
});

test.each([
	["doesn't answer", () => null],
	[
		"fails",
		() => {
			throw new Error("No launcher");
		},
	],
])("a launcher that %s shows the toast", async (_, reply) => {
	const at = workspace({ id: "t1" });
	prepare();
	answer = reply;
	await click(at.row());
	expect(error).toHaveBeenCalledWith("The launcher didn't answer");
});

test("a click as the row comes in opens nothing and sends nothing", async () => {
	const now = spyOn(performance, "now");
	try {
		now.mockReturnValue(10_000);
		const at = workspace({ id: "t1" });
		ask();
		now.mockReturnValue(20_000);
		prepare();
		const take = at.pane("t1").querySelector("[data-fleet-suggestion]");
		now.mockReturnValue(20_499);
		await click(take as Element, 1);
		await click(at.row(), 1);
		expect(asked).toEqual([]);
		now.mockReturnValue(20_500);
		await click(at.row(), 1);
		expect(asked).toHaveLength(1);
	} finally {
		now.mockRestore();
	}
});

test("a click as the footer takes the row over opens nothing", async () => {
	const now = spyOn(performance, "now");
	try {
		now.mockReturnValue(10_000);
		const at = workspace({ id: "t1" });
		prepare();
		now.mockReturnValue(20_000);
		await at.show({ id: "t1", isInFront: false });
		now.mockReturnValue(20_499);
		await click(at.row(), 1);
		expect(asked).toEqual([]);
		now.mockReturnValue(20_500);
		await click(at.row(), 1);
		expect(asked).toHaveLength(1);
	} finally {
		now.mockRestore();
	}
});

test.each([
	["strip", "t1"],
	["footer", undefined],
])("a key held in the %s as the action changes opens nothing and types nothing", async (_, terminal) => {
	const at = workspace(paneFor(terminal));
	prepare({ terminal });
	pass();
	const pressed = at.row() as HTMLElement;
	const space = { key: " ", code: "Space" };
	pressed.focus();
	fireEvent.keyDown(pressed, space);
	prepare({ terminal, id: "8", label: "Read the plan" });
	await click(pressed);
	expect(asked).toEqual([]);
	const field = at.pane("t1").querySelector("textarea") as Element;
	expect(fireEvent.keyDown(field, { ...space, repeat: true })).toBe(false);
	expect(fireEvent.keyUp(field, space)).toBe(false);
	expect(fireEvent.keyDown(field, space)).toBe(true);
	await click(at.row());
	expect(asked).toEqual([
		{ op: "open-action", hostId: "h1", workspace: "w1", id: "8" },
	]);
});

test("the answers keep their keys under the row", async () => {
	const at = workspace({ id: "t1" });
	prepare();
	ask();
	fireEvent.keyDown(at.pane("t1").querySelector("textarea") as Element, {
		key: "Enter",
		altKey: true,
	});
	expect(at.pane("t1").querySelector("[data-fleet-suggestion]")).toBeNull();
	expect(at.places()).toEqual(["t1"]);
});

test("a row that goes with the focus gives it to the terminal", () => {
	const at = workspace({ id: "t1" });
	prepare();
	(at.row() as HTMLElement).focus();
	board();
	expect(focus).toHaveBeenCalledTimes(1);
});

const THREE: Partial<FleetAction>[] = [
	{ id: "1", label: "Read the notes" },
	{ id: "2", label: "Read the plan" },
	{ id: "3", label: "Read the bill" },
];
const askWithSuggestions = () =>
	act(() =>
		useFleetAsksStore.getState().setAsks([
			{
				...ASK,
				suggestions: {
					set: "s1",
					items: [
						{ n: 1, text: "No", sends: true },
						{ n: 2, text: "Later", sends: true },
					],
				},
			},
		]),
	);
const openedIds = () => asked.map((press) => (press as { id: string }).id);
const lineIds = (at: ReturnType<typeof workspace>) =>
	at.lines().map((line) => line.getAttribute("data-fleet-action-line"));
const openList = (at: ReturnType<typeof workspace>) =>
	fireEvent.click(at.toggle() as Element, { detail: 0 });

test("one item looks as before, also with others that are done", () => {
	const at = workspace({ id: "t1" });
	prepare();
	const before = at.row().outerHTML;
	board({}, { id: "8", label: "Read the plan", isDone: true });
	expect(at.row().outerHTML).toBe(before);
	expect(at.toggle()).toBeNull();
	board({ isDone: true });
	expect(at.places()).toEqual([]);
});

test("Tab goes from the list's button to its first line", () => {
	const at = workspace({ id: "t1" });
	board(...THREE);
	openList(at);
	const buttons = [...document.querySelectorAll("button")];
	const next = buttons[buttons.indexOf(at.toggle() as HTMLButtonElement) + 1];
	expect(next).toBe(at.lines()[0] as HTMLButtonElement);
});

test("several items show how many are left and the next one", async () => {
	const at = workspace({ id: "t1" });
	const [first, second, third] = THREE;
	board(
		{ ...first, isOpened: true },
		{ ...second, isNext: true },
		{ ...third },
	);
	expect(at.row().textContent).toBe("⌃⌥OOpen 3Read the plan");
	expect(at.toggle()?.getAttribute("aria-label")).toBe(
		"List everything to open",
	);
	expect(at.lines()).toEqual([]);
	await click(at.row());
	expect(openedIds()).toEqual(["2"]);
	board(
		{ ...first, isDone: true },
		{ ...second, isOpened: true },
		{ ...third, isOpened: true },
	);
	expect(at.row().textContent).toBe("⌃⌥OOpen 2Read the plan");
});

test.each([
	["t1", "t1"],
	["t2", "t2"],
])("two terminals each have an item: with %s in front the one under %s names the next", async (front, place) => {
	const inFront = (id: string) => ({ id, isInFront: id === front });
	const at = workspace(inFront("t1"), inFront("t2"));
	board(
		{ id: "1", terminal: "t1", label: "First" },
		{ id: "2", terminal: "t2", label: "Second" },
	);
	pass();
	expect(at.places()).toEqual([place]);
	expect(at.row().textContent).toBe("⌃⌥OOpen 2First");
	await click(at.row());
	expect(openedIds()).toEqual(["1"]);
});

test("a split draws the row under the terminal of the next item", () => {
	const at = workspace({ id: "t1" }, { id: "t2" });
	board({ id: "1", terminal: "t2" }, { id: "2" });
	expect(at.places()).toEqual(["t2"]);
	board({ id: "1", terminal: "t2" }, { id: "2", isNext: true });
	expect(at.places()).toEqual(["t1"]);
});

test("a next item with no terminal goes under one on show", () => {
	const at = workspace({ id: "t1" });
	board({ id: "1", terminal: undefined, label: "Elsewhere" }, { id: "2" });
	expect(at.places()).toEqual(["t1"]);
	expect(at.row().textContent).toContain("Elsewhere");
});

test("the row names the launcher's next item, and not the list's first", async () => {
	const at = workspace({ id: "t1" });
	const [first, second, third] = THREE;
	board(
		{ ...first },
		{ ...second, isOpened: true, isNext: true },
		{ ...third },
	);
	expect(at.row().textContent).toBe("⌃⌥OOpen 3Read the plan");
	await click(at.row());
	expect(openedIds()).toEqual(["2"]);
});

const KEYLESS = THREE.map((item) => ({ ...item, isKeyless: true as const }));

test("while ⌃⌥O opens nothing the row keeps its item with no key hint, and a click opens it", async () => {
	const at = workspace({ id: "t1" });
	const [first, second, third] = THREE;
	board({ ...first }, { ...second, isNext: true }, { ...third });
	expect(at.row().textContent).toBe("⌃⌥OOpen 3Read the plan");
	board(...KEYLESS);
	board(...KEYLESS.toReversed());
	expect(at.row().textContent).toBe("Open 3Read the plan");
	expect(at.row().hasAttribute("aria-keyshortcuts")).toBe(false);
	await click(at.row());
	expect(openedIds()).toEqual(["2"]);
	board({ ...first }, { ...second }, { ...third, isNext: true });
	expect(at.row().textContent).toBe("⌃⌥OOpen 3Read the bill");
});

test.each([
	["done", [{ ...KEYLESS[1], isDone: true as const }]],
	["gone", []],
])("while ⌃⌥O opens nothing and the row's item is %s, it names the first live one with no key hint", async (_, rest) => {
	const at = workspace({ id: "t1" });
	board({ ...THREE[0] }, { ...THREE[1], isNext: true }, { ...THREE[2] });
	board(...rest, { ...KEYLESS[0] }, { ...KEYLESS[2] });
	expect(at.row().textContent).toBe("Open 2Read the notes");
	await click(at.row());
	expect(openedIds()).toEqual(["1"]);
});

test("a finished page on top shows nothing once nothing else is left", () => {
	const at = workspace({ id: "t1" });
	board({ isDone: true, isNext: true }, { id: "8", isDone: true });
	pass();
	expect(at.places()).toEqual([]);
});

test("a line whose item has ended is refused, and only the launcher says so", async () => {
	const at = workspace({ id: "t1" });
	board(...THREE);
	openList(at);
	answer = () => ({ op: "open-action", opened: false });
	await click(at.lines()[2] as Element);
	expect(openedIds()).toEqual(["3"]);
	expect(error).not.toHaveBeenCalled();
	expect(at.lines()).toHaveLength(3);
});

test("caps the list at three rows", () => {
	const at = workspace({ id: "t1" });
	board(...THREE, { id: "4" }, { id: "5" });
	openList(at);
	expect(lineIds(at)).toEqual(["1", "2", "3", "4", "5"]);
	// Three times h-7. The story measures it.
	expect(at.lines()[0]?.closest("ul")?.style.maxHeight).toBe("84px");
	for (const line of at.lines()) expect(line.className).toContain("h-7");
	openList(at);
	expect(at.lines()).toEqual([]);
});

test("the list names the items, so the row over it only counts them", () => {
	const at = workspace({ id: "t1" });
	board(...THREE);
	expect(at.row().textContent).toBe("⌃⌥OOpen 3Read the notes");
	openList(at);
	expect(at.row().textContent).toBe("⌃⌥OOpen 3");
	openList(at);
	expect(at.row().textContent).toBe("⌃⌥OOpen 3Read the notes");
});

test("a done line has no highlight", () => {
	const at = workspace({ id: "t1" });
	board(...THREE.slice(0, 2), { id: "4", isDone: true });
	openList(at);
	const lights = at.lines().map((line) => line.className.includes("hover:bg"));
	expect(lights).toEqual([true, true, false]);
});

test("a line's press sends its ID, also once it was opened or done", async () => {
	const at = workspace({ id: "t1" });
	board(...THREE, { id: "4", isOpened: true }, { id: "5", isDone: true });
	openList(at);
	const marks = at
		.lines()
		.map((line) => line.querySelector("svg")?.getAttribute("aria-label"));
	expect(marks).toEqual([undefined, undefined, undefined, "Opened", "Done"]);
	for (const line of at.lines().slice(2)) await click(line);
	expect(openedIds()).toEqual(["3", "4", "5"]);
});

test("the list closes at one item, and stays closed when more come", () => {
	const at = workspace({ id: "t1" });
	const [first, second, third] = THREE;
	board(...THREE);
	openList(at);
	board({ ...first, isDone: true }, { ...second }, { ...third });
	expect(at.lines()).toHaveLength(3);
	at.lines()[1]?.focus();
	board({ ...second });
	expect(at.lines()).toEqual([]);
	expect(focus).toHaveBeenCalledTimes(1);
	board(...THREE);
	expect(at.toggle()).not.toBeNull();
	expect(at.lines()).toEqual([]);
});

test.each([
	["a line", (at: ReturnType<typeof workspace>) => at.lines()[1]],
	["the row", (at: ReturnType<typeof workspace>) => at.row()],
	[
		"the terminal",
		(at: ReturnType<typeof workspace>) =>
			at.pane("t1").querySelector("textarea"),
	],
])("Escape in %s closes the list and returns the focus", (_, find) => {
	const at = workspace({ id: "t1" });
	board(...THREE);
	openList(at);
	focus.mockImplementation(() =>
		at.pane("t1").querySelector("textarea")?.focus(),
	);
	const from = find(at) as HTMLElement;
	from.focus();
	const key = { key: "Escape", code: "Escape" };
	expect(fireEvent.keyDown(from, key)).toBe(false);
	expect(at.lines()).toEqual([]);
	expect(focus).toHaveBeenCalledTimes(1);
	const field = at.pane("t1").querySelector("textarea") as Element;
	expect(document.activeElement).toBe(field);
	expect(fireEvent.keyDown(field, { ...key, repeat: true })).toBe(false);
	expect(fireEvent.keyUp(field, key)).toBe(false);
	// The next one is the agent's.
	expect(fireEvent.keyDown(field, key)).toBe(true);
});

test("Escape in another terminal of the split leaves the list open", () => {
	const at = workspace({ id: "t1" }, { id: "t2" });
	board(...THREE);
	openList(at);
	const other = at.pane("t2").querySelector("textarea") as Element;
	expect(fireEvent.keyDown(other, { key: "Escape", code: "Escape" })).toBe(
		true,
	);
	expect(at.lines()).toHaveLength(3);
});

test("suggestions fold while the list is open, and come back", async () => {
	const at = workspace({ id: "t1" });
	board(...THREE);
	askWithSuggestions();
	const more = () => at.pane("t1").querySelector("[data-fleet-more-answers]");
	fireEvent.click(more() as Element);
	expect(at.answers("t1")).toEqual(["1", "2", ""]);
	openList(at);
	expect(at.answers("t1")).toEqual([""]);
	// The count keeps its room, so the arrow the user clicked stays under the pointer.
	expect(more()?.closest(".invisible")).not.toBeNull();
	const field = at.pane("t1").querySelector("textarea") as Element;
	const first = { key: "¡", code: "Digit1", altKey: true };
	expect(fireEvent.keyDown(field, first)).toBe(false);
	fireEvent.keyUp(field, first);
	openList(at);
	expect(at.answers("t1")).toEqual(["1", "2", ""]);
	expect(more()?.closest(".invisible")).toBeNull();
	expect(asked).toEqual([]);

	openList(at);
	fireEvent.keyDown(field, { key: "Enter", code: "Enter", altKey: true });
	jest.useRealTimers();
	await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
	expect(asked).toEqual([expect.objectContaining({ action: "take" })]);
	// "Not sent" would show where the list is.
	expect(at.lines()).toHaveLength(0);
});

test("the list never covers the answer the user is editing", () => {
	const at = workspace({ id: "t1" });
	board(...THREE);
	askWithSuggestions();
	openList(at);
	expect(at.lines()).toHaveLength(3);
	openList(at);
	const pane = at.pane("t1");
	fireEvent.click(pane.querySelector("[data-fleet-more-answers]") as Element);
	fireEvent.click(
		pane.querySelector("[data-fleet-suggestion-edit]") as Element,
	);
	expect(pane.querySelectorAll("textarea").length).toBeGreaterThan(1);
	expect(at.lines()).toHaveLength(0);
	expect(pane.querySelector("[data-fleet-action-list]")).toBeNull();
	expect(at.row()).not.toBeNull();
});

const inFooter = THREE.map((item) => ({ ...item, terminal: undefined }));

test.each([
	["in the right pane", "right", false],
	["with the footer behind the right pane", "center", true],
])("Escape in a terminal %s leaves the footer's list open", (_, area, isBehind) => {
	isCenterInert = isBehind;
	const at = workspace({ id: "t1", area, hostId: null });
	board(...inFooter);
	pass();
	openList(at);
	const field = at.pane("t1").querySelector("textarea") as Element;
	expect(fireEvent.keyDown(field, { key: "Escape", code: "Escape" })).toBe(
		true,
	);
	expect(at.lines()).toHaveLength(3);
});

test("the list stays open as its row moves to the footer", async () => {
	const at = workspace({ id: "t1" });
	board(...THREE);
	openList(at);
	await at.show({ id: "t1", isInFront: false });
	expect(at.places()).toEqual(["footer"]);
	expect(at.lines()).toHaveLength(3);
});

test("a click as the list opens or changes opens nothing and sends nothing", async () => {
	const now = spyOn(performance, "now");
	try {
		now.mockReturnValue(10_000);
		const at = workspace({ id: "t1" });
		board(...THREE);
		askWithSuggestions();
		now.mockReturnValue(20_000);
		openList(at);
		now.mockReturnValue(20_499);
		await click(at.lines()[0] as Element, 1);
		await click(
			at.pane("t1").querySelector("[data-fleet-suggestion]") as Element,
			1,
		);
		expect(asked).toEqual([]);
		now.mockReturnValue(30_000);
		board(...THREE.toReversed());
		now.mockReturnValue(30_499);
		await click(at.lines()[0] as Element, 1);
		expect(asked).toEqual([]);
		now.mockReturnValue(30_500);
		await click(at.lines()[0] as Element, 1);
		expect(openedIds()).toEqual(["3"]);
	} finally {
		now.mockRestore();
	}
});

test.each([
	["strip", "t1"],
	["footer", undefined],
])("a click as the list's button goes or comes back in the %s opens nothing", async (_, terminal) => {
	const now = spyOn(performance, "now");
	try {
		now.mockReturnValue(10_000);
		const at = workspace(paneFor(terminal));
		board({ id: "1", terminal }, { id: "2", terminal });
		pass();
		const clickAt = async (time: number) => {
			now.mockReturnValue(time);
			await click(at.row(), 1);
			return openedIds();
		};
		now.mockReturnValue(20_000);
		board({ id: "1", terminal }, { id: "2", terminal, isDone: true });
		expect(at.toggle()).toBeNull();
		expect(await clickAt(20_499)).toEqual([]);
		expect(await clickAt(20_500)).toEqual(["1"]);
		now.mockReturnValue(30_000);
		board({ id: "1", terminal }, { id: "2", terminal });
		expect(at.toggle()).not.toBeNull();
		expect(await clickAt(30_499)).toEqual(["1"]);
		expect(await clickAt(30_500)).toEqual(["1", "1"]);
	} finally {
		now.mockRestore();
	}
});

const HINT_GOES = {
	"⌃⌥O opens nothing": [{ isKeyless: true }],
	"another Mac has the workspace": [{}, { hostId: "h2" }],
} satisfies Record<string, Partial<FleetAction>[]>;
test.each([
	["strip", "⌃⌥O opens nothing", "t1"],
	["footer", "⌃⌥O opens nothing", undefined],
	["strip", "another Mac has the workspace", "t1"],
	["footer", "another Mac has the workspace", undefined],
] as const)("a click as the key hint in the %s goes or comes back opens nothing: %s", async (_, why, terminal) => {
	const now = spyOn(performance, "now");
	try {
		now.mockReturnValue(10_000);
		const at = workspace(paneFor(terminal));
		board({ terminal });
		pass();
		const clickAt = async (time: number) => {
			now.mockReturnValue(time);
			await click(at.row(), 1);
			return asked.length;
		};
		now.mockReturnValue(20_000);
		board(...HINT_GOES[why].map((action) => ({ terminal, ...action })));
		expect(at.row().textContent).toBe("OpenRead the notes");
		expect(await clickAt(20_499)).toBe(0);
		expect(await clickAt(20_500)).toBe(1);
		now.mockReturnValue(30_000);
		board({ terminal });
		expect(at.row().textContent).toBe("⌃⌥OOpenRead the notes");
		expect(await clickAt(30_499)).toBe(1);
		expect(await clickAt(30_500)).toBe(2);
	} finally {
		now.mockRestore();
	}
});

test("a Space held on a line as Escape closes the list types nothing in the terminal", () => {
	const at = workspace({ id: "t1" });
	board(...THREE);
	openList(at);
	const field = at.pane("t1").querySelector("textarea") as HTMLElement;
	focus.mockImplementation(() => field.focus());
	const line = at.lines()[1] as HTMLElement;
	const space = { key: " ", code: "Space" };
	line.focus();
	fireEvent.keyDown(line, space);
	fireEvent.keyDown(line, { key: "Escape", code: "Escape" });
	expect(document.activeElement).toBe(field);
	expect(fireEvent.keyDown(field, { ...space, repeat: true })).toBe(false);
	expect(fireEvent.keyUp(field, space)).toBe(false);
	expect(fireEvent.keyDown(field, space)).toBe(true);
});

test("letting go of another key keeps a held Space from the terminal", () => {
	const at = workspace({ id: "t1" });
	prepare();
	const row = at.row() as HTMLElement;
	const space = { key: " ", code: "Space" };
	row.focus();
	fireEvent.keyDown(row, space);
	fireEvent.keyUp(row, { key: "Shift", code: "ShiftLeft" });
	board();
	const field = at.pane("t1").querySelector("textarea") as Element;
	expect(fireEvent.keyDown(field, { ...space, repeat: true })).toBe(false);
	expect(fireEvent.keyUp(field, space)).toBe(false);
});

test("a Space held on a line that goes types nothing in the terminal", () => {
	const at = workspace({ id: "t1" });
	board(...THREE);
	openList(at);
	const line = at.lines()[2] as HTMLElement;
	const space = { key: " ", code: "Space" };
	line.focus();
	fireEvent.keyDown(line, space);
	board(...THREE.slice(0, 2));
	expect(focus).toHaveBeenCalledTimes(1);
	const field = at.pane("t1").querySelector("textarea") as Element;
	expect(fireEvent.keyDown(field, { ...space, repeat: true })).toBe(false);
	expect(fireEvent.keyUp(field, space)).toBe(false);
	expect(at.lines()).toHaveLength(2);
});

// Last, since it needs the real clock.
test("a click on Yes, send in the footer sends the words the user read there", async () => {
	jest.useRealTimers();
	workspace(paneFor(undefined));
	prepare({ terminal: undefined, kind: "peer", hasWords: true });
	act(() =>
		useFleetActionsStore.getState().setFile({
			...{ hostId: "h1", workspaceId: "w1", id: "7", at: 1, state: "ready" },
			...{ person: "Maya", network: "Signal", words: ["See you at six"] },
			...{ files: [], sha256: "a".repeat(64), canSend: true, note: "" },
		}),
	);
	const wait = (ms: number) =>
		act(() => new Promise((resolve) => setTimeout(resolve, ms)));
	// The footer waits a moment for a terminal to come.
	await wait(520);
	const send = document.querySelector("[data-fleet-send-words]") as Element;
	const press = async () => {
		fireEvent.mouseDown(send, { detail: 1 });
		await click(send, 1);
	};
	await press();
	expect(asked).toEqual([]);
	await wait(560);
	await press();
	expect(asked).toEqual([
		{
			...{ op: "open-send", hostId: "h1", workspace: "w1", id: "7" },
			words: "a".repeat(64),
		},
	]);
	// ⌥↩ waits this long after words, and the other tests' clock stands still.
	cleanup();
	await wait(520);
});
