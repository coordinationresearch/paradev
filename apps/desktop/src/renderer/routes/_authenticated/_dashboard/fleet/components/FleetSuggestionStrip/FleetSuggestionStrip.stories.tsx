import "@xterm/xterm/css/xterm.css";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	createWorkspaceStore,
	type PaneRegistry,
	Workspace,
} from "@superset/panes";
import type { FleetAction, FleetWords } from "main/lib/fleet-actions";
import type { FleetAsk } from "main/lib/fleet-asks";
import { useEffect, useRef, useState } from "react";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import {
	type StoryElectronAnswers,
	StoryElectronTrpcProvider,
} from "renderer/lib/storybook/StoryElectronTrpcProvider";
import { getDefaultTerminalAppearance } from "renderer/lib/terminal/appearance";
import { waitForFontReady } from "renderer/lib/terminal/font-settle";
import {
	attachToContainer,
	createRuntime,
	disposeRuntime,
	type TerminalRuntime,
} from "renderer/lib/terminal/terminal-runtime";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import {
	expect,
	fireEvent,
	fn,
	spyOn,
	userEvent,
	waitFor,
	within,
} from "storybook/test";
import { useFleetActionsStore } from "../../utils/fleetActions";
import { askPlace, useFleetAsksStore } from "../../utils/fleetAsks";
import { usePromptsStore } from "../../utils/prompts";
import { useWaitingMessagesStore } from "../../utils/waitingMessages";
import { FleetOpenFooter } from "../FleetOpenFooter";
import { FleetSuggestionStrip } from "./FleetSuggestionStrip";

const LONG =
	"Yes, ship the blue icon now, keep the red one for the beta, and tell the design channel once both builds are out";
const SCREEN = [
	...Array.from({ length: 60 }, (_, n) => `  checked icon ${n + 1} of 60`),
	"",
	"● Both icons are ready.",
	"  Quick: should I ship the blue one?",
	"",
	"❯ ",
].join("\r\n");
const ask = (terminal: string, recommendation: string): FleetAsk => ({
	hostId: "studio",
	workspace: "icons",
	terminal,
	id: `question-${terminal}`,
	hash: "a1",
	ask: "Should I ship the blue one?",
	recommendation,
});

const suggested = (
	terminal: string,
	recommendation: string,
	second = "Yes, and the red one too",
): FleetAsk => ({
	...ask(terminal, recommendation),
	suggestions: {
		set: "s1",
		items: [
			{ n: 1, text: "No, wait for the red one", sends: true },
			{ n: 2, text: second, sends: true },
			{ n: 3, text: "Tell the design channel first", sends: false },
		],
	},
});

/** Every size each terminal took, and every byte it would have sent. */
const seen = new Map<
	string,
	{ runtime: TerminalRuntime; sizes: string[]; sent: string[] }
>();

/** A real terminal over the strip, laid out as in a workspace. */
function Pane({ id, screen = SCREEN }: { id: string; screen?: string }) {
	const surface = useRef<HTMLDivElement>(null);
	const field = useRef<HTMLTextAreaElement>(null);
	const [runtime, setRuntime] = useState<TerminalRuntime | null>(null);
	useEffect(() => {
		if (!surface.current) return;
		const created = createRuntime(id, getDefaultTerminalAppearance(), {
			initialBuffer: screen,
		});
		const sizes: string[] = [];
		const sent: string[] = [];
		created.terminal.onResize(({ cols, rows }) =>
			sizes.push(`${cols}x${rows}`),
		);
		created.terminal.onData((data) => sent.push(data));
		seen.set(id, { runtime: created, sizes, sent });
		attachToContainer(created, surface.current, undefined, { focus: false });
		setRuntime(created);
		return () => {
			seen.delete(id);
			disposeRuntime(created);
		};
	}, [id, screen]);
	return (
		<div
			className="flex h-full min-w-0 flex-1 flex-col border p-2"
			data-testid={id}
		>
			<div className="relative min-h-0 flex-1 overflow-hidden">
				<div ref={surface} className="h-full w-full" />
			</div>
			<FleetSuggestionStrip
				hostId="studio"
				workspaceId="icons"
				terminalId={id}
				terminal={runtime?.terminal ?? null}
				surfaceRef={surface}
				fieldRef={field}
				typeAnswer={async () => null}
			/>
		</div>
	);
}

/** What the launcher is asked, and what it says. */
const launcher = fn();
const answers: StoryElectronAnswers = { "window.askFleetLaunch": launcher };
const SENT = { op: "answer", sent: true, why: null, uncertain: false };

const refused = (why: string) => ({ ...SENT, sent: false, why });

const meta = {
	component: Pane,
	beforeEach: () => {
		launcher.mockReset();
		launcher.mockReturnValue(SENT);
		useFleetAsksStore.setState(useFleetAsksStore.getInitialState(), true);
		useFleetActionsStore.setState(useFleetActionsStore.getInitialState(), true);
		useWaitingMessagesStore.setState({ messages: {} });
		// A screenshot can't read a WebGL terminal, so this one draws in the DOM.
		const { getContext } = HTMLCanvasElement.prototype;
		const spy = spyOn(HTMLCanvasElement.prototype, "getContext");
		spy.mockImplementation(function (
			this: HTMLCanvasElement,
			...[kind, options]: Parameters<typeof getContext>
		) {
			return kind === "webgl2" ? null : getContext.call(this, kind, options);
		} as typeof getContext);
		return () => spy.mockRestore();
	},
	render: (args) => (
		<StoryElectronTrpcProvider answers={answers}>
			<div className="flex h-[340px] w-[720px] max-w-full">
				<Pane {...args} />
			</div>
		</StoryElectronTrpcProvider>
	),
} satisfies Meta<typeof Pane>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The terminal once it has taken its pane's size. */
async function settled(id: string) {
	await waitFor(() => expect(seen.get(id)?.sizes.length).toBeGreaterThan(0));
	const at = seen.get(id);
	if (!at) throw new Error(`No terminal ${id}`);
	// The terminal measures again once its font has loaded.
	const { fontFamily = "", fontSize = 14 } = at.runtime.terminal.options;
	await waitForFontReady({ fontFamily, fontSize });
	let last = "";
	await waitFor(() => {
		const before = last;
		last = JSON.stringify(sizeOf(at.runtime));
		expect(last).toBe(before);
	});
	await waitFor(() =>
		expect(at.runtime.terminal.buffer.active.baseY).toBeGreaterThan(0),
	);
	return at;
}
const sizeOf = ({ terminal }: TerminalRuntime) => ({
	cols: terminal.cols,
	rows: terminal.rows,
});
const list = (...asks: FleetAsk[]) =>
	useFleetAsksStore.getState().setAsks(asks);
const key = (id: string, init: object) => {
	const input = seen.get(id)?.runtime.terminal.textarea;
	if (!input) throw new Error(`No input in ${id}`);
	return fireEvent.keyDown(input, { altKey: true, ...init });
};
const take = (id: string) => key(id, { key: "Enter", keyCode: 13 });
/** Longer than a terminal waits before it measures its box. */
const measured = () => new Promise((resolve) => setTimeout(resolve, 600));

/** The count at the end of the line, which opens the other answers. */
const openAnswers = async (canvasElement: HTMLElement) =>
	userEvent.click(
		await waitFor(() => {
			const more = canvasElement.querySelector("[data-fleet-more-answers]");
			if (!more) throw new Error("No more answers");
			return more;
		}),
	);
/** The box of the last line with text. */
function lastLine({ terminal }: TerminalRuntime): DOMRect {
	const rows = [
		...(terminal.element?.querySelectorAll(".xterm-rows > div") ?? []),
	];
	const last = rows.findLast((row) => row.textContent?.trim());
	if (!last) throw new Error("No text on the screen");
	return last.getBoundingClientRect();
}
const top = (element: Element) => element.getBoundingClientRect().top;
const lineOf = (canvasElement: HTMLElement) => {
	const line = canvasElement.querySelector("[data-fleet-strip] > div");
	if (!line) throw new Error("No line");
	return line;
};
/** The line is at the terminal's bottom right, and as wide as its words. */
async function expectCorner(canvasElement: HTMLElement) {
	const line = lineOf(canvasElement);
	const box = line.getBoundingClientRect();
	// Not the cover behind them, which is as wide as the terminal.
	const pills = line.querySelectorAll(":scope > .pointer-events-auto");
	const first = pills[0]?.getBoundingClientRect();
	const last = pills[pills.length - 1]?.getBoundingClientRect();
	const screen = canvasElement
		.querySelector(".xterm")
		?.parentElement?.getBoundingClientRect();
	await expect(last?.right).toBe(box.right);
	await expect(first?.left).toBeGreaterThan(box.left);
	await expect(box.bottom).toBe(screen?.bottom);
}

export const Recommended: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		const { runtime, sizes, sent } = await settled("main");
		const { terminal } = runtime;
		terminal.focus();
		terminal.scrollToLine(5);
		const before = sizeOf(runtime);
		sizes.length = 0;

		list(ask("main", "Yes"));
		await within(canvasElement).findByRole("button");
		await measured();
		await expect(sizeOf(runtime)).toEqual(before);
		await expect(terminal.buffer.active.viewportY).toBe(5);
		await expect(terminal.textarea).toHaveFocus();

		await take("main");
		await waitFor(() =>
			expect(within(canvasElement).queryByRole("button")).toBeNull(),
		);
		await measured();
		await expect(sizeOf(runtime)).toEqual(before);
		await expect(sizes).toEqual([]);
		await expect(terminal.buffer.active.viewportY).toBe(5);
		await expect(terminal.textarea).toHaveFocus();
		await expect(sent).toEqual([]);

		// With no strip, the terminal gets the key.
		await take("main");
		await expect(sent).toEqual(["\x1b\r"]);

		terminal.scrollToBottom();
		useFleetAsksStore.setState(useFleetAsksStore.getInitialState(), true);
		list({ ...ask("main", "Yes"), id: "next" });
		await within(canvasElement).findByRole("button");
		await measured();
		await expect(sizes).toEqual([]);
		const { viewportY, baseY } = terminal.buffer.active;
		await expect(viewportY).toBe(baseY);
		await expectCorner(canvasElement);
	},
};

export const NarrowSplit: Story = {
	args: { id: "left" },
	render: () => (
		<StoryElectronTrpcProvider answers={answers}>
			<div className="flex h-[340px] w-[520px]">
				<Pane id="left" />
				<Pane id="right" />
			</div>
		</StoryElectronTrpcProvider>
	),
	play: async ({ canvasElement }) => {
		const left = await settled("left");
		const right = await settled("right");
		const before = sizeOf(right.runtime);
		left.sizes.length = 0;
		list(suggested("left", LONG, LONG));
		const pane = within(within(canvasElement).getByTestId("left"));
		for (const row of await pane.findAllByRole("button")) {
			await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
			await expect(row.clientHeight).toBeLessThanOrEqual(28);
		}
		await openAnswers(within(canvasElement).getByTestId("left"));
		// Every word shows, however narrow the pane is.
		for (const text of pane.getAllByText(LONG).slice(1)) {
			await expect(text.scrollHeight).toBeLessThanOrEqual(text.clientHeight);
		}
		await measured();
		await expect(left.sizes).toEqual([]);
		await expect(
			within(within(canvasElement).getByTestId("right")).queryByRole("button"),
		).toBeNull();
		await expect(sizeOf(right.runtime)).toEqual(before);
	},
};

export const Suggested: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		const { runtime, sizes, sent } = await settled("main");
		runtime.terminal.focus();
		const before = sizeOf(runtime);
		sizes.length = 0;
		list(suggested("main", "Yes"));
		const [first] = await within(canvasElement).findAllByRole("button");
		if (!first) throw new Error("No rows");
		const end = lastLine(runtime).bottom;
		await openAnswers(canvasElement);
		await expect(third(canvasElement)).toBeVisible();
		await measured();
		await expect(lastLine(runtime).bottom).toBe(end);
		// The sorter reads the screen again before it sends, so it can't be redrawn.
		await expect(sizes).toEqual([]);
		await expect(sizeOf(runtime)).toEqual(before);
		await expectCorner(canvasElement);
		await expect(sent).toEqual([]);
	},
};

const field = (canvasElement: HTMLElement) =>
	waitFor(() => {
		const edit = canvasElement.querySelector<HTMLTextAreaElement>(
			"[data-fleet-suggestion-field]",
		);
		if (!edit) throw new Error("No field");
		return edit;
	});
const editThird = async (canvasElement: HTMLElement) => {
	if (!third(canvasElement)) await openAnswers(canvasElement);
	await key("main", { key: "£", code: "Digit3", keyCode: 51 });
};
const third = (canvasElement: HTMLElement) =>
	canvasElement.querySelector('[data-fleet-suggestion="3"]');

export const Editing: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		const { runtime, sizes, sent } = await settled("main");
		runtime.terminal.focus();
		sizes.length = 0;
		list(suggested("main", "Yes"));
		await within(canvasElement).findAllByRole("button");
		await editThird(canvasElement);
		const edit = await field(canvasElement);
		await expect(edit).toHaveFocus();
		await userEvent.keyboard(" thing");
		await expect(edit).toHaveValue("Tell the design channel first thing");
		await measured();
		await expect(sizes).toEqual([]);
		await expect(sent).toEqual([]);
	},
};

/** The user also wrote an answer while the Mac was away, so this one can't go. */
export const EditingBesideMessage: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		const { runtime } = await settled("main");
		runtime.terminal.focus();
		list(suggested("main", "Yes"));
		await within(canvasElement).findAllByRole("button");
		await editThird(canvasElement);
		const message = {
			terminalId: "main",
			workspaceId: "icons",
			hostId: "studio",
			agent: "claude" as const,
			text: "Yes",
			status: "waiting" as const,
			sessionId: null,
			rev: 1,
			read: null,
			changedAt: 1,
		};
		useWaitingMessagesStore.setState({ messages: { main: message } });
		const edit = await field(canvasElement);
		await userEvent.keyboard("{Enter}");
		await expect(launcher).not.toHaveBeenCalled();
		await expect(edit).toHaveValue("Tell the design channel first");
		await measured();
	},
};

/** In a full-screen agent without the mouse, the wheel sends arrows. */
export const WheelWhileEditing: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		const { runtime, sent } = await settled("main");
		const { terminal } = runtime;
		terminal.focus();
		await new Promise<void>((done) =>
			terminal.write("\x1b[?1049h\x1b[HShould I ship the blue one?", done),
		);
		list(suggested("main", "Yes"));
		await within(canvasElement).findAllByRole("button");
		const wheel = () =>
			canvasElement.querySelector(".xterm-screen")?.dispatchEvent(
				new WheelEvent("wheel", {
					deltaY: 60,
					bubbles: true,
					cancelable: true,
				}),
			);
		wheel();
		await expect(sent.join("")).toContain("\x1b[B");
		await editThird(canvasElement);
		await field(canvasElement);
		wheel();
		await measured();
		await field(canvasElement);
	},
};

export const Refused: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		const { runtime, sizes, sent } = await settled("main");
		runtime.terminal.focus();
		sizes.length = 0;
		launcher.mockReturnValue(refused("the agent's screen changed"));
		list(suggested("main", "Yes"));
		await within(canvasElement).findAllByRole("button");
		await take("main");
		const why = await within(canvasElement).findByRole("status");
		await expect(why).toHaveTextContent("Not sent: the agent's screen changed");
		await measured();
		await expect(runtime.terminal.textarea).toHaveFocus();
		await expect(sizes).toEqual([]);
		await expect(sent).toEqual([]);
	},
};

/** The user's words come back in the row they came from. */
export const RefusedEdit: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		const { runtime, sizes, sent } = await settled("main");
		runtime.terminal.focus();
		sizes.length = 0;
		launcher.mockReturnValue(refused("the agent's screen changed"));
		list(suggested("main", "Yes"));
		await within(canvasElement).findAllByRole("button");
		await editThird(canvasElement);
		await field(canvasElement);
		await userEvent.keyboard(" thing{Enter}");
		await within(canvasElement).findByRole("status");
		await expect(launcher.mock.calls[0]?.[0]).toMatchObject({
			action: "suggested",
			set: "s1",
			n: 3,
			text: "Tell the design channel first thing",
			edited: true,
		});
		await expect(third(canvasElement)).toHaveTextContent(
			"Tell the design channel first thing",
		);
		await waitFor(() => expect(runtime.terminal.textarea).toHaveFocus());
		await measured();
		await expect(sizes).toEqual([]);
		await expect(sent).toEqual([]);
	},
};

export const MaybeSent: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		await settled("main");
		launcher.mockReturnValue({ ...SENT, sent: false, uncertain: true });
		list(suggested("main", "Yes"));
		await within(canvasElement).findAllByRole("button");
		await openAnswers(canvasElement);
		await key("main", { key: "¡", code: "Digit1", keyCode: 49 });
		const note = await within(canvasElement).findByRole("status");
		await expect(note).toHaveTextContent("May have been sent");
		await expect(third(canvasElement)).toBeNull();
		await measured();
	},
};

/** The answer to the question before this one was refused. */
export const RefusedThenAsked: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		await settled("main");
		const { promise, resolve } = Promise.withResolvers<unknown>();
		launcher.mockReturnValue(promise);
		list(suggested("main", "Yes"));
		await within(canvasElement).findAllByRole("button");
		await openAnswers(canvasElement);
		await key("main", { key: "¡", code: "Digit1", keyCode: 49 });
		list({
			...ask("main", "The green one"),
			id: "next",
			ask: "Which one is next?",
		});
		resolve(refused("the agent moved on"));
		await within(canvasElement).findByRole("status");
		await expect(
			canvasElement.querySelectorAll("[data-fleet-suggestion]"),
		).toHaveLength(1);
		await measured();
	},
};

/** The least a split can be. What is over the terminal scrolls and stays in its box. */
export const ShortSplit: Story = {
	args: { id: "main" },
	render: (args) => (
		<StoryElectronTrpcProvider answers={answers}>
			<div className="flex h-[160px] w-[520px]">
				<Pane {...args} />
			</div>
		</StoryElectronTrpcProvider>
	),
	play: async ({ canvasElement }) => {
		const { runtime, sizes } = await settled("main");
		runtime.terminal.focus();
		sizes.length = 0;
		list(suggested("main", "Yes"));
		await within(canvasElement).findAllByRole("button");
		await editThird(canvasElement);
		const edit = await field(canvasElement);
		await fireEvent.change(edit, { target: { value: "a line\n".repeat(20) } });
		await measured();
		const clip = within(canvasElement).getByTestId("main")
			.firstElementChild as HTMLElement;
		const over = clip.lastElementChild as HTMLElement;
		await expect(over.contains(edit)).toBe(true);
		await expect(top(over)).toBeGreaterThan(top(clip));
		await expect(sizes).toEqual([]);
	},
};

/** Long words never take the whole row, so the prompt at its left stays in view. */
export const LongInNarrowSplit: Story = {
	args: { id: "main" },
	render: (args) => (
		<StoryElectronTrpcProvider answers={answers}>
			<div className="flex h-[340px] w-[520px]">
				<Pane {...args} />
			</div>
		</StoryElectronTrpcProvider>
	),
	play: async ({ canvasElement }) => {
		await settled("main");
		const box = () => lineOf(canvasElement).getBoundingClientRect();
		const left = (selector: string) =>
			canvasElement.querySelector(selector)?.getBoundingClientRect().left;
		prepare({ label: LONG });
		await openRow(canvasElement);
		await expect(left("[data-fleet-action]")).toBeGreaterThan(
			box().left + box().width * 0.25,
		);
		list(suggested("main", LONG));
		await within(canvasElement).findByText(LONG, {
			selector: "[data-fleet-suggestion] *",
		});
		await expect(left("[data-fleet-action]")).toBeGreaterThan(
			box().left + box().width * 0.15,
		);
	},
};

/** Long answers in the least a split can be: they scroll, and their top isn't cut off. */
export const ShortSplitAnswers: Story = {
	...ShortSplit,
	play: async ({ canvasElement }) => {
		await settled("main");
		list(suggested("main", "Yes", `${LONG}. `.repeat(6)));
		await openAnswers(canvasElement);
		const first = await waitFor(() => {
			const row = canvasElement.querySelector('[data-fleet-suggestion="1"]');
			if (!row) throw new Error("No first answer");
			return row;
		});
		const clip = within(canvasElement).getByTestId("main")
			.firstElementChild as HTMLElement;
		await expect(top(first)).toBeGreaterThanOrEqual(top(clip));
	},
};

/** Nothing moves a screen with few lines either. */
export const ShortScreen: Story = {
	args: { id: "main", screen: "Quick: should I ship the blue one?\r\n\r\n❯ " },
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(seen.get("main")?.sizes.length).toBeGreaterThan(0),
		);
		await measured();
		const at = seen.get("main");
		const screen = canvasElement.querySelector(".xterm-screen");
		if (!at || !screen) throw new Error("No terminal");
		const before = top(screen);
		at.sizes.length = 0;
		list(suggested("main", "Yes"));
		await within(canvasElement).findAllByRole("button");
		await measured();
		await expect(top(screen)).toBe(before);
		await expect(at.sizes).toEqual([]);
	},
};

const prepare = (...actions: Partial<FleetAction>[]) =>
	useFleetActionsStore.getState().setActions(
		actions.map((action) => ({
			hostId: "studio",
			workspaceId: "icons",
			id: "7",
			label: "Compare the two icons side by side",
			terminal: "main",
			...action,
		})),
	);
const openRows = (canvasElement: HTMLElement) =>
	[...canvasElement.querySelectorAll("[data-fleet-action]")].filter(
		(row) => !row.closest("[inert]"),
	);
const openRow = (canvasElement: HTMLElement) =>
	waitFor(() => {
		const [row] = openRows(canvasElement);
		if (!row) throw new Error("No Open row");
		return row;
	});

/** The session asks nothing, and the user keeps typing under what it prepared. */
export const OpenRow: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		const { runtime, sizes, sent } = await settled("main");
		runtime.terminal.focus();
		sizes.length = 0;
		prepare({});
		const row = await openRow(canvasElement);
		await measured();
		await expectCorner(canvasElement);
		await userEvent.click(row);
		await expect(launcher).toHaveBeenCalledTimes(1);
		await expect(runtime.terminal.textarea).toHaveFocus();
		prepare();
		await waitFor(() => expect(openRows(canvasElement)).toEqual([]));
		await measured();
		prepare({});
		await openRow(canvasElement);
		await measured();
		await expect(sizes).toEqual([]);
		await expect(sent).toEqual([]);
	},
};

export const OpenRowBesideAnswers: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		const { runtime, sizes, sent } = await settled("main");
		runtime.terminal.focus();
		sizes.length = 0;
		const { suggestions, ...question } = suggested("main", "Yes");
		list({
			...question,
			suggestions: suggestions && {
				...suggestions,
				items: suggestions.items.slice(0, 2),
			},
		});
		await within(canvasElement).findAllByRole("button");
		prepare({});
		const row = await openRow(canvasElement);
		await measured();
		const [first] = canvasElement.querySelectorAll("[data-fleet-suggestion]");
		if (!first) throw new Error("No recommendation");
		await expect(top(first)).toBe(top(row));
		await expectCorner(canvasElement);
		prepare();
		await measured();
		prepare({});
		await openRow(canvasElement);
		await measured();
		await expect(sizes).toEqual([]);
		await expect(sent).toEqual([]);
	},
};

const terminalPane = (terminalId: string) => ({
	kind: "terminal",
	data: { terminalId },
});
const registry: PaneRegistry<PaneViewerData> = {
	terminal: {
		keepAlive: true,
		renderPane: ({ pane }) => (
			<Pane id={(pane.data as { terminalId: string }).terminalId} />
		),
	},
};

/** The workspace's own tabs over its footer, as on its page. */
function TwoTabs() {
	const [store] = useState(() => {
		const created = createWorkspaceStore<PaneViewerData>();
		for (const id of ["other", "main"]) {
			created
				.getState()
				.addTab({ id, titleOverride: id, panes: [terminalPane(id)] });
		}
		return created;
	});
	return (
		<DndProvider backend={HTML5Backend}>
			<div className="flex h-[420px] w-[720px] flex-col">
				<Workspace store={store} registry={registry} keepAliveTabs={2} />
				<FleetOpenFooter
					workspace={{ id: "icons", hostId: "studio" }}
					store={store}
				/>
			</div>
		</DndProvider>
	);
}

/** The row goes under the terminal in front, in no frame twice or gone, and resizes neither. */
export const OpenRowBehindTab: Story = {
	args: { id: "main" },
	render: () => (
		<StoryElectronTrpcProvider answers={answers}>
			<TwoTabs />
		</StoryElectronTrpcProvider>
	),
	play: async ({ canvasElement }) => {
		const tab = (name: string) =>
			userEvent.click(within(canvasElement).getByText(name));
		const { sizes } = await settled("main");
		sizes.length = 0;
		prepare({});
		const inStrip = await openRow(canvasElement);
		await expect(inStrip.closest("[data-testid=main]")).not.toBeNull();
		await measured();
		const counts = new Set<number>();
		let isWatching = true;
		const watch = () => {
			counts.add(openRows(canvasElement).length);
			if (isWatching) requestAnimationFrame(watch);
		};
		watch();

		await tab("other");
		await waitFor(() =>
			expect(
				openRows(canvasElement)[0]?.closest("[data-testid=other]"),
			).toBeTruthy(),
		);
		await expect(
			canvasElement.querySelector("[data-fleet-open-footer]"),
		).toBeNull();
		await measured();
		const other = await settled("other");
		other.sizes.length = 0;
		prepare();
		await measured();
		prepare({});
		await openRow(canvasElement);
		await measured();
		await expect(other.sizes).toEqual([]);
		counts.clear();

		await tab("main");
		await waitFor(() =>
			expect(
				openRows(canvasElement)[0]?.closest("[data-testid=main]"),
			).toBeTruthy(),
		);
		await measured();
		isWatching = false;
		await expect([...counts]).toEqual([1]);
		await expect(sizes).toEqual([]);
	},
};

const prepareThree = (terminal?: string) =>
	prepare(
		{ id: "1", terminal },
		{ id: "2", terminal, label: "Sign in to the sample console" },
		{ id: "3", terminal, label: "Read the sample report" },
	);
const toggleList = (canvasElement: HTMLElement) =>
	userEvent.click(
		within(canvasElement).getByRole("button", {
			name: "List everything to open",
		}),
	);
const actionLines = (canvasElement: HTMLElement) =>
	canvasElement.querySelectorAll("[data-fleet-action-line]");

/** The list opens over the terminal, and the recommendation stays in the line. */
export const OpenListBesideAnswers: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		const { runtime, sizes, sent } = await settled("main");
		runtime.terminal.focus();
		const before = sizeOf(runtime);
		sizes.length = 0;
		list(suggested("main", "Yes"));
		prepareThree("main");
		await openRow(canvasElement);
		await measured();
		const end = lastLine(runtime).bottom;
		const arrow = canvasElement.querySelector("[data-fleet-action-list]");
		const arrowLeft = arrow?.getBoundingClientRect().left;
		await toggleList(canvasElement);
		const lines = actionLines(canvasElement);
		await expect(lines).toHaveLength(3);
		// A second click where the user made the first closes the list.
		await expect(arrow?.getBoundingClientRect().left).toBe(arrowLeft);
		await expect(
			canvasElement.querySelector("[data-fleet-more-answers]"),
		).not.toBeVisible();
		// Nothing of the terminal is drawn over the list.
		const { left, top: lineTop } = (
			lines[0] as Element
		).getBoundingClientRect();
		const drawn = document.elementFromPoint(left + 60, lineTop + 14);
		await expect(lines[0]?.contains(drawn)).toBe(true);
		await expect(
			canvasElement.querySelectorAll("[data-fleet-suggestion]"),
		).toHaveLength(1);
		await measured();
		await expect(lastLine(runtime).bottom).toBe(end);
		await expect(runtime.terminal.textarea).toHaveFocus();
		await userEvent.keyboard("{Escape}");
		await expect(actionLines(canvasElement)).toHaveLength(0);
		await expect(runtime.terminal.textarea).toHaveFocus();
		await measured();
		await expect(sizes).toEqual([]);
		await expect(sizeOf(runtime)).toEqual(before);
		await expect(sent).toEqual([]);
	},
};

const listBox = (canvasElement: HTMLElement) => {
	const box = actionLines(canvasElement)[0]?.closest("ul");
	if (!box) throw new Error("No list");
	return box.getBoundingClientRect();
};
/** A click at the left of the open list is still the terminal's. */
async function expectTerminalBeside(canvasElement: HTMLElement) {
	const { left, top } = listBox(canvasElement);
	const { left: start } = lineOf(canvasElement).getBoundingClientRect();
	await expect(left).toBeGreaterThan(start + 20);
	for (const y of [top + 10, top + 100]) {
		const under = document.elementFromPoint(start + 10, y);
		await expect(under?.closest(".xterm")).not.toBeNull();
	}
}

/** The list is as wide as its longest name, and the agent's prompt stays in view at its left. */
export const OpenListOverPrompt: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		await settled("main");
		prepareThree("main");
		await openRow(canvasElement);
		await measured();
		await toggleList(canvasElement);
		await measured();
		await expectTerminalBeside(canvasElement);
		const row = canvasElement.querySelector("[data-fleet-action]");
		const box = listBox(canvasElement);
		await expect(box.right).toBe(
			lineOf(canvasElement).getBoundingClientRect().right,
		);
		await expect(box.left).toBe(row?.getBoundingClientRect().left);
	},
};

/** Beside an answer in a narrow split, the list keeps the width that its names need. */
export const OpenListNarrowBesideAnswer: Story = {
	...LongInNarrowSplit,
	play: async ({ canvasElement }) => {
		await settled("main");
		list(suggested("main", LONG));
		prepareThree("main");
		await openRow(canvasElement);
		await measured();
		await toggleList(canvasElement);
		await measured();
		const line = lineOf(canvasElement).getBoundingClientRect();
		const box = listBox(canvasElement);
		await expect(box.left).toBeGreaterThanOrEqual(line.left);
		await expect(box.right).toBeLessThanOrEqual(line.right);
		for (const name of canvasElement.querySelectorAll(
			"[data-fleet-action-line] .truncate",
		)) {
			await expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
		}
	},
};

/** The pane over a short terminal keeps its message box: the list scrolls in what room there is. */
export const OpenListShortTerminal: Story = {
	args: { id: "main" },
	render: (args) => (
		<StoryElectronTrpcProvider answers={answers}>
			<div className="flex h-[90px] w-[520px]">
				<Pane {...args} />
			</div>
		</StoryElectronTrpcProvider>
	),
	play: async ({ canvasElement }) => {
		await settled("main");
		prepareThree("main");
		await openRow(canvasElement);
		await measured();
		await toggleList(canvasElement);
		await measured();
		const clip = within(canvasElement).getByTestId("main")
			.firstElementChild as HTMLElement;
		const box = listBox(canvasElement);
		await expect(box.top).toBeGreaterThanOrEqual(top(clip));
		await expect(box.height).toBeGreaterThanOrEqual(28);
	},
};

const MESSAGE: FleetWords = {
	hostId: "studio",
	workspaceId: "icons",
	id: "1",
	at: 1,
	state: "ready",
	person: "Maya Sample",
	network: "Signal",
	words: ["Hi Maya", "Both icons are ready. Want to look at them at six?"],
	files: [],
	sha256: "a".repeat(64),
	canSend: true,
	note: "",
};

/** The words of the row's message are all that ⌥↩ sends, once the user had time to read them. */
export const WordsOverTerminal: Story = {
	args: { id: "main" },
	play: async ({ canvasElement }) => {
		const { runtime, sizes, sent } = await settled("main");
		// The user sent the user's last prompt, so ⌥↩ isn't a new line in it.
		usePromptsStore.getState().typed(askPlace("studio", "icons", "main"), "\r");
		runtime.terminal.focus();
		sizes.length = 0;
		list(suggested("main", "Yes"));
		prepareThree("main");
		await openRow(canvasElement);
		const end = lastLine(runtime).bottom;
		useFleetActionsStore.getState().setFile(MESSAGE);
		const send = await within(canvasElement).findByRole("button", {
			name: /Yes, send$/,
		});
		await take("main");
		await expect(launcher).not.toHaveBeenCalled();
		await expect(
			canvasElement.querySelector("[data-fleet-suggestion]"),
		).toBeNull();
		await measured();
		await expect(send).toBeVisible();
		await expect(lastLine(runtime).bottom).toBe(end);
		await expect(sizes).toEqual([]);
		launcher.mockReturnValue({ op: "open-send", result: "sent" });
		await take("main");
		await within(canvasElement).findByText("Sent");
		await expect(launcher).toHaveBeenCalledTimes(1);
		await expect(launcher.mock.calls[0]?.[0]).toEqual({
			op: "open-send",
			hostId: "studio",
			workspace: "icons",
			id: "1",
			words: MESSAGE.sha256,
		});
		await expect(runtime.terminal.textarea).toHaveFocus();
		await expect(sent).toEqual([]);
	},
};

/** Claude Code draws its box as wide as the terminal, so a narrow one needs shorter lines. */
const agentScreen = (cols: number) => {
	const rule = `\x1b[90m${"─".repeat(cols)}\x1b[0m`;
	return [
		...Array.from(
			{ length: 24 },
			(_, n) => `  \x1b[90mchecked icon ${n + 1}\x1b[0m`,
		),
		"",
		"● Both icons are ready, and the page has them side by side.",
		"",
		"  \x1b[1mQ1\x1b[0m Ship the blue icon to everyone?        ➡ Yes, today",
		"  \x1b[1mQ2\x1b[0m Keep the red one for the beta?         ➡ Yes",
		"  \x1b[1mQ3\x1b[0m Match the menu bar's own grey?         ➡ Yes",
		"",
		"  Grill: answer Q1 to Q3, or say yes",
		"",
		rule,
		"❯ ",
		rule,
		"  \x1b[32m➜\x1b[0m  \x1b[36micons\x1b[0m \x1b[34mgit:(\x1b[31mblue-icon\x1b[34m)\x1b[0m  Opus 5.6",
		"  \x1b[33m██████░░░░ ctx 61%\x1b[0m  \x1b[36m22h59m\x1b[0m",
		"  \x1b[31m▸▸ bypass permissions on\x1b[0m \x1b[90m(shift+tab to cycle)\x1b[0m\x1b[?25l",
	].join("\r\n");
};
const showAgent = (isOpening: boolean) => {
	list({
		...ask("main", "Yes to all three"),
		suggestions: {
			set: "s1",
			items: [
				{
					n: 1,
					text: "Q1 yes. Q2 yes, but have the app say why it's red and ask which one I meant instead of just refusing. Q3 yes.",
					sends: true,
				},
				{
					n: 2,
					text: "Yes to Q1 and Q2. On Q3 match the menu bar more closely, and show me both side by side before you build the rest of the set",
					sends: true,
				},
			],
		},
	});
	if (isOpening) prepareThree("main");
};
const agentStory = (play: Story["play"], width = 1144): Story => ({
	args: { id: "main", screen: agentScreen(width < 1000 ? 70 : 94) },
	render: (args) => (
		<StoryElectronTrpcProvider answers={answers}>
			<div className="flex h-[440px]" style={{ width }}>
				<Pane {...args} />
			</div>
		</StoryElectronTrpcProvider>
	),
	play,
});

/** An agent's whole screen, with nothing to answer. */
export const AgentQuiet = agentStory(async () => {
	await settled("main");
});
export const AgentAsks = agentStory(async ({ canvasElement }) => {
	const { runtime, sizes } = await settled("main");
	const end = lastLine(runtime).bottom;
	sizes.length = 0;
	showAgent(true);
	await openRow(canvasElement);
	await measured();
	await expect(lastLine(runtime).bottom).toBe(end);
	await expect(sizes).toEqual([]);
});
/** In a narrow split the line keeps the answer's words and drops the rest, to cover less of the status. */
export const AgentAsksNarrow = agentStory(async ({ canvasElement }) => {
	const { runtime, sizes } = await settled("main");
	const end = lastLine(runtime).bottom;
	sizes.length = 0;
	showAgent(true);
	await openRow(canvasElement);
	await measured();
	const answer = within(canvasElement).getByText("Yes to all three");
	await expect(answer.scrollWidth).toBeLessThanOrEqual(answer.clientWidth);
	await expectCorner(canvasElement);
	await expect(lastLine(runtime).bottom).toBe(end);
	await expect(sizes).toEqual([]);
}, 680);

/** The recommendation in the agent's box, over the row where the user would type it. */
async function inPrompt(canvasElement: HTMLElement, runtime: TerminalRuntime) {
	return waitFor(() => {
		const answer = canvasElement.querySelector<HTMLElement>(
			"[data-fleet-prompt-answer]",
		);
		if (!answer) throw new Error("No answer in the box");
		const row = [
			...(runtime.terminal.element?.querySelectorAll(".xterm-rows > div") ??
				[]),
		].find((row) => row.textContent?.startsWith("❯"));
		if (!row) throw new Error("No box");
		expect(Math.abs(top(answer) - top(row))).toBeLessThan(1);
		return answer;
	});
}
const enter = (id: string) =>
	key(id, { key: "Enter", code: "Enter", keyCode: 13, altKey: false });

/** Return sends the recommendation, and the terminal gets none of it. */
export const InPrompt = agentStory(async ({ canvasElement }) => {
	const { runtime, sizes, sent } = await settled("main");
	runtime.terminal.focus();
	sizes.length = 0;
	sent.length = 0;
	list(ask("main", "Yes to all three"));
	await inPrompt(canvasElement, runtime);
	await expect(
		canvasElement.querySelector("[data-fleet-suggestion]"),
	).toBeNull();
	await measured();
	await enter("main");
	await waitFor(() => expect(launcher).toHaveBeenCalledTimes(1));
	await expect(
		canvasElement.querySelector("[data-fleet-prompt-answer='sending']"),
	).not.toBeNull();
	await measured();
	await expect(sent).toEqual([]);
	await expect(sizes).toEqual([]);

	list({ ...ask("main", "Yes to all three"), id: "next", ask: "And now?" });
	await inPrompt(canvasElement, runtime);
	await measured();
});

/** The first letter takes its place, and goes to the agent. */
export const TypedOverPrompt = agentStory(async ({ canvasElement }) => {
	const { runtime, sent } = await settled("main");
	runtime.terminal.focus();
	list(ask("main", "Yes to all three"));
	await inPrompt(canvasElement, runtime);
	sent.length = 0;
	await userEvent.keyboard("n");
	await expect(sent).toEqual(["n"]);
	await waitFor(() =>
		expect(
			canvasElement.querySelector("[data-fleet-prompt-answer]"),
		).toBeNull(),
	);
	await expect(launcher).not.toHaveBeenCalled();
});

/** A long one shows every word, since Return sends it. */
export const LongInPrompt = agentStory(async ({ canvasElement }) => {
	const { runtime } = await settled("main");
	runtime.terminal.focus();
	list(ask("main", LONG));
	const answer = await inPrompt(canvasElement, runtime);
	await expect(answer.scrollWidth).toBeLessThanOrEqual(answer.clientWidth);
	const line = answer.querySelector("[data-fleet-prompt-line]");
	await expect(line?.getBoundingClientRect().top).toBeCloseTo(
		answer.getBoundingClientRect().bottom,
		0,
	);
}, 680);

/** With no room for every word, it's in the line, and Return is the agent's. */
export const TooLongForPrompt = agentStory(async ({ canvasElement }) => {
	const { runtime, sent } = await settled("main");
	runtime.terminal.focus();
	list(ask("main", `${LONG}. `.repeat(6).trim()));
	await waitFor(() =>
		expect(
			canvasElement.querySelector("[data-fleet-suggestion]"),
		).not.toBeNull(),
	);
	await measured();
	await expect(
		canvasElement.querySelector("[data-fleet-prompt-answer]"),
	).toBeNull();
	sent.length = 0;
	await enter("main");
	await expect(sent).toEqual(["\r"]);
	await expect(launcher).not.toHaveBeenCalled();
}, 680);

/** Without the focus it's gray, so it's clear which terminal Return is for. */
export const InPromptWithoutFocus = agentStory(async ({ canvasElement }) => {
	const { runtime } = await settled("main");
	runtime.terminal.blur();
	showAgent(true);
	await inPrompt(canvasElement, runtime);
	await openRow(canvasElement);
});

const arrow = (name: "Down" | "Right", keyCode: number) =>
	key("main", {
		key: `Arrow${name}`,
		code: `Arrow${name}`,
		keyCode,
		altKey: false,
	});

/** ↓ swaps the next answer into the box, every word of it, and the terminal gets none of it. */
export const OtherAnswersInPrompt = agentStory(async ({ canvasElement }) => {
	const { runtime, sizes, sent } = await settled("main");
	const end = lastLine(runtime).bottom;
	runtime.terminal.focus();
	showAgent(true);
	await expect(await inPrompt(canvasElement, runtime)).toHaveTextContent("1/3");
	sizes.length = 0;
	sent.length = 0;
	await arrow("Down", 40);
	const answer = await inPrompt(canvasElement, runtime);
	await expect(answer).toHaveTextContent(/^Q1 yes\. Q2 yes, but/);
	await expect(answer).toHaveTextContent("2/3");
	await expect(answer.scrollWidth).toBeLessThanOrEqual(answer.clientWidth);
	await measured();
	await expect(lastLine(runtime).bottom).toBe(end);
	await expect(sizes).toEqual([]);
	await expect(sent).toEqual([]);
	await expect(launcher).not.toHaveBeenCalled();
});

/** The app's terminal has a layer for links over its text, and a click on the answer's keys still reaches them. */
export const ClickedInPrompt = agentStory(async ({ canvasElement }) => {
	const { runtime } = await settled("main");
	runtime.terminal.focus();
	const links = document.createElement("canvas");
	links.className = "xterm-link-layer";
	// The layer and its place are the WebGL renderer's, which stories don't have.
	links.style.cssText =
		"position:absolute;inset:0;width:100%;height:100%;z-index:2";
	runtime.terminal.element?.querySelector(".xterm-screen")?.append(links);
	showAgent(false);
	const answer = await inPrompt(canvasElement, runtime);
	for (const button of answer.querySelectorAll("button")) {
		const { left, top, width, height } = button.getBoundingClientRect();
		const under = document.elementFromPoint(left + width / 2, top + height / 2);
		await expect(button.contains(under)).toBe(true);
	}
	const [send, next] = [...answer.querySelectorAll("kbd")].map(top);
	await expect(next).toBe(send);
});

/** Under the open list of answers is only the button that closes it, with no room for words beside it. */
export const ListOverPrompt = agentStory(async ({ canvasElement }) => {
	const { runtime } = await settled("main");
	runtime.terminal.focus();
	list({
		...ask("main", "Yes to all three"),
		suggestions: {
			set: "s1",
			items: [{ n: 1, text: `${LONG}. `.repeat(6).trim(), sends: true }],
		},
	});
	await inPrompt(canvasElement, runtime);
	await arrow("Down", 40);
	const close = await waitFor(() => {
		const button = canvasElement.querySelector<HTMLElement>(
			"[data-fleet-more-answers][aria-expanded=true]",
		);
		if (!button) throw new Error("The list isn't open");
		return button;
	});
	await expect(close.innerText).not.toContain("more");
	const words = close.querySelector("span");
	await expect(words?.getBoundingClientRect().width).toBe(0);
});

export const OtherAnswersInNarrowPrompt = agentStory(
	async ({ canvasElement }) => {
		const { runtime } = await settled("main");
		runtime.terminal.focus();
		showAgent(true);
		await inPrompt(canvasElement, runtime);
		await arrow("Down", 40);
		const answer = await inPrompt(canvasElement, runtime);
		await expect(answer).toHaveTextContent("2/3");
		await expect(answer.scrollWidth).toBeLessThanOrEqual(answer.clientWidth);
	},
	680,
);

/** → types the answer into the agent's box, and presses nothing there. */
export const EditedInPrompt = agentStory(async ({ canvasElement }) => {
	const { runtime, sent } = await settled("main");
	runtime.terminal.focus();
	showAgent(false);
	await inPrompt(canvasElement, runtime);
	await arrow("Down", 40);
	sent.length = 0;
	await arrow("Right", 39);
	await expect(sent.join("")).toMatch(/^Q1 yes\. Q2 yes, but.*Q3 yes\.$/);
	await waitFor(() =>
		expect(
			canvasElement.querySelector("[data-fleet-prompt-answer]"),
		).toBeNull(),
	);
	await expect(launcher).not.toHaveBeenCalled();
});
