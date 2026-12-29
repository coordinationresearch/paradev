import type { Meta, StoryObj } from "@storybook/react-vite";
import type { FleetWords } from "main/lib/fleet-actions";
import { useRef } from "react";
import { expect, fn, within } from "storybook/test";
import type { WordsView } from "../../../../utils/fleetWords";
import { FleetOpenRow } from "../../FleetOpenRow";
import { OpenWords } from "./OpenWords";

const ACTION = {
	hostId: "studio",
	workspaceId: "icons",
	id: "7",
	label: "Send the reply to Maya",
	terminal: "main",
};
const HASH = "a".repeat(64);
const SHORT = "Both icons are ready. Want to look at them at six?";
const WORDS: FleetWords = {
	hostId: "studio",
	workspaceId: "icons",
	id: "7",
	at: 1,
	state: "ready",
	person: "Maya Sample",
	network: "Signal",
	words: [SHORT],
	files: [],
	sha256: HASH,
	canSend: true,
	note: "",
};
const LONG = [
	"Hi Maya,\n\nThe blue icon goes out to everyone today, and the red one stays in the beta until you have looked at it on a small screen.",
	"What I still need from you:\n1. The name for the third icon\n2. Whether the grey matches your menu bar\n3. A time on Thursday",
	"There is no rush on any of it. If Thursday is full, Friday morning works as well, and I can bring the prints so we can hold them next to each other. https://example.com/a/very/long/address/that/does/not/break/anywhere/at/all/in/a/narrow/pane",
];

interface PaneProps {
	words: FleetWords;
	/** The size of the terminal under the words. */
	width: number;
	height: number;
	hasSendKey: boolean;
}

/** The row as a strip draws it, over the last lines of a terminal. */
function Pane({ words, width, height, hasSendKey }: PaneProps) {
	const pane = useRef<HTMLDivElement>(null);
	const view: WordsView = { ...words, key: `7|${words.sha256}` };
	return (
		<div className="flex flex-col bg-background" style={{ width, height }}>
			<div
				ref={pane}
				data-testid="pane"
				className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden whitespace-pre font-mono text-muted-foreground text-xs leading-4"
			>
				{Array.from({ length: 24 }, (_, n) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: the lines never move.
					<div key={n}>{`  checked icon ${n + 1} of 24 at every size`}</div>
				))}
			</div>
			<div className="relative z-10 h-0 shrink-0">
				<div className="@container/strip pointer-events-none absolute inset-x-0 bottom-0 flex justify-end">
					<FleetOpenRow
						className="pointer-events-auto max-w-full bg-popover outline outline-border -outline-offset-1"
						action={ACTION}
						list={{
							items: [ACTION],
							hasKey: true,
							hasWordsKey: true,
							isOpen: false,
							words: view,
							setOpen: fn(),
						}}
						hasSendKey={hasSendKey}
						isAimed={() => true}
						isTerminal={() => false}
						findPane={() => pane.current}
						onSendWords={fn()}
						onCloseWords={fn()}
						onReturnFocus={fn()}
					/>
				</div>
			</div>
		</div>
	);
}

const box = (element: Element | null) => {
	if (!element) throw new Error("Not drawn");
	return element.getBoundingClientRect();
};
const viewOf = (canvasElement: HTMLElement) =>
	canvasElement.querySelector("[data-fleet-words]");
const scrollOf = (canvasElement: HTMLElement) => {
	const scroll = canvasElement.querySelector("[data-fleet-words-scroll]");
	if (!scroll) throw new Error("No words");
	return scroll;
};

/** The user can read all of who gets it, by scrolling when there is no room. */
async function expectWholeRecipient(canvasElement: HTMLElement) {
	const recipient = canvasElement.querySelector("[data-fleet-recipient]");
	const scroll = recipient?.closest(".overflow-y-auto");
	if (!recipient || !scroll) throw new Error("No recipient");
	await expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth);
	const end = box(recipient).bottom - box(scroll).top + scroll.scrollTop;
	await expect(end).toBeLessThanOrEqual(scroll.scrollHeight + 1);
	const isCut = (part: Element) =>
		getComputedStyle(part).textOverflow === "ellipsis";
	await expect([...scroll.querySelectorAll("*")].some(isCut)).toBe(false);
}

/** The view is in its pane, right over the row and even with its right end. */
async function expectInPane(canvasElement: HTMLElement) {
	const pane = box(within(canvasElement).getByTestId("pane"));
	const view = box(viewOf(canvasElement));
	const row = box(canvasElement.querySelector("[data-fleet-action]"));
	await expect(view.top).toBeGreaterThanOrEqual(pane.top);
	await expect(view.left).toBeGreaterThanOrEqual(pane.left);
	await expect(view.right).toBe(pane.right);
	await expect(view.bottom).toBe(row.top - 4);
	await expect(view.width).toBeLessThanOrEqual(560);
	await expectWholeRecipient(canvasElement);
	const send = canvasElement.querySelector("[data-fleet-send-words]");
	if (!send) return;
	await expect(box(send).right).toBeLessThanOrEqual(view.right);
	await expect(box(send).bottom).toBeLessThanOrEqual(view.bottom);
}

const meta = {
	component: Pane,
	subcomponents: { OpenWords },
	args: { words: WORDS, width: 900, height: 340, hasSendKey: true },
	play: async ({ canvasElement }) => {
		await expectInPane(canvasElement);
	},
} satisfies Meta<typeof Pane>;

export default meta;
type Story = StoryObj<typeof meta>;
const state = (words: Partial<FleetWords>) => ({
	args: { words: { ...WORDS, ...words } },
});

export const OneMessage: Story = {};

export const TwoMessages: Story = {
	...state({ words: ["Hi Maya", SHORT] }),
	play: async ({ canvasElement }) => {
		await expectInPane(canvasElement);
		const [first, second] = canvasElement.querySelectorAll(
			"[data-fleet-message]",
		);
		await expect(box(second ?? null).top).toBeGreaterThan(
			box(first ?? null).bottom,
		);
	},
};

export const ThreeMessages: Story = {
	...state({
		words: ["Hi Maya", SHORT, "I bring the prints.\nYou bring the coffee."],
	}),
	play: async ({ canvasElement }) => {
		await expectInPane(canvasElement);
		await expect(
			canvasElement.querySelectorAll("[data-fleet-message]"),
		).toHaveLength(3);
		const scroll = scrollOf(canvasElement);
		await expect(scroll.scrollHeight).toBe(scroll.clientHeight);
	},
};

/** Eight lines, and the rest scrolls. */
export const LongWords: Story = {
	...state({ words: LONG }),
	play: async ({ canvasElement }) => {
		await expectInPane(canvasElement);
		const scroll = scrollOf(canvasElement);
		await expect(scroll.clientHeight).toBe(168);
		await expect(scroll.scrollHeight).toBeGreaterThan(168);
		await expect(scroll.scrollWidth).toBe(scroll.clientWidth);
	},
};

export const WithFile: Story = state({
	files: ["blue-icon-at-every-size.pdf"],
});

export const Loading: Story = state({
	state: "loading",
	words: [],
	sha256: "",
	canSend: false,
});
export const Sending: Story = state({ state: "sending", canSend: false });
export const Sent: Story = state({ state: "sent", canSend: false });
export const Changed: Story = state({
	state: "changed",
	words: ["Both icons are ready. Want to look at them at seven?"],
});
/** Nothing went, so the user may press again. */
export const Refused: Story = state({
	state: "refused",
	note: "The app didn't answer, so nothing was sent.",
});
export const RefusedWithoutYes: Story = {
	...state({
		state: "refused",
		canSend: false,
		note: "You changed it in the app. Send it there.",
	}),
	play: async ({ canvasElement }) => {
		await expectInPane(canvasElement);
		await expect(within(canvasElement).queryByText("Yes, send")).toBeNull();
	},
};
export const Unsure: Story = state({ state: "unsure", canSend: false });
export const Failed: Story = state({
	state: "error",
	words: [],
	sha256: "",
	canSend: false,
	note: "The app isn't running",
});
/** The app sends this one itself, so there is only the way to it. */
export const CantSendHere: Story = state({
	canSend: false,
	note: "The app sends voice notes only from its own window",
});

/** No terminal is under it, so ⌥↩ sends nothing. */
export const WithoutSendKey: Story = { args: { hasSendKey: false } };

export const NarrowPane: Story = {
	args: { words: { ...WORDS, words: LONG }, width: 280 },
	play: async ({ canvasElement }) => {
		await expectInPane(canvasElement);
		await expect(box(viewOf(canvasElement)).width).toBe(280);
		const scroll = scrollOf(canvasElement);
		await expect(scroll.scrollWidth).toBe(scroll.clientWidth);
	},
};

const LONG_NAME =
	"Maya Alexandra Sample-Example and the whole icon review group of the sample studio";

export const LongName: Story = state({ person: LONG_NAME });
const sendOf = (canvasElement: HTMLElement) =>
	canvasElement.querySelector("[data-fleet-send-words]");
/** A part is out of sight, so there is only the way to all of it. */
async function expectNoSend(canvasElement: HTMLElement) {
	await expectInPane(canvasElement);
	await expect(sendOf(canvasElement)).toBeNull();
	const view = box(viewOf(canvasElement));
	const why = within(canvasElement).getByText("Too long to show here");
	const memo = canvasElement.querySelector("[data-fleet-words-app]");
	await expect(why).toBeVisible();
	await expect(memo).toBeVisible();
	await expect(box(why).right).toBeLessThanOrEqual(box(memo).left);
	await expect(box(memo).right).toBeLessThanOrEqual(view.right);
}

/** All of it is on the one line, so the user can send it there. */
export const ShortTerminalWholeMessage: Story = {
	args: {
		words: { ...WORDS, words: ["See you at six"] },
		width: 640,
		height: 84,
	},
	play: async ({ canvasElement }) => {
		await expectInPane(canvasElement);
		await expect(sendOf(canvasElement)).toBeVisible();
		await expect(
			within(canvasElement).queryByText("Too long to show here"),
		).toBeNull();
	},
};

/** The name comes before the words, on the one line that scrolls. */
export const ShortTerminalLongName: Story = {
	args: {
		words: { ...WORDS, person: LONG_NAME },
		width: 640,
		height: 84,
	},
	play: async ({ canvasElement }) => expectNoSend(canvasElement),
};

/** No room for a line each: the words are one line that scrolls. */
export const ShortTerminal: Story = {
	args: { words: { ...WORDS, words: LONG }, width: 640, height: 84 },
	play: async ({ canvasElement }) => {
		await expectNoSend(canvasElement);
		const scroll = scrollOf(canvasElement);
		await expect(scroll.clientHeight).toBe(28);
		await expect(scroll.scrollHeight).toBeGreaterThan(28);
		await expect(scroll.clientWidth).toBeGreaterThan(90);
	},
};

/** Not even the start of the words fits beside why the user can't send them here. */
export const ShortNarrowTerminal: Story = {
	args: {
		words: { ...WORDS, words: LONG, state: "changed" },
		width: 300,
		height: 84,
	},
	play: async ({ canvasElement }) => {
		await expectNoSend(canvasElement);
		await expect(scrollOf(canvasElement)).not.toBeVisible();
		const note = viewOf(canvasElement)?.querySelector("output");
		await expect(note).toHaveTextContent("Changed");
		await expect(note?.scrollWidth).toBeLessThanOrEqual(note?.clientWidth ?? 0);
	},
};
