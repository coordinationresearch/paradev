import type { Meta, StoryObj } from "@storybook/react-vite";
import type { FleetAction, FleetWords } from "main/lib/fleet-actions";
import { type CSSProperties, useState } from "react";
import { expect, fn, spyOn, userEvent } from "storybook/test";
import { canSendWords } from "../../utils/fleetWords";
import { countsAsYes } from "../../utils/wordsOnScreen";
import { FleetCardStack } from "../FleetCardStack";
import { FLEET_CHAT_WIDTH_CLASSNAME } from "../FleetChatBox";
import { useCardView } from "../FleetSuggestionStrip/hooks/useCardView";

const ACTION: FleetAction = {
	hostId: "studio",
	workspaceId: "icons",
	id: "7",
	label: "Send the reply to Maya",
	kind: "peer",
	hasWords: true,
	terminal: "main",
};
const PAGE: FleetAction = {
	...ACTION,
	id: "8",
	label: "Look at the icon page",
	kind: "page",
	hasWords: undefined,
};
const BUILD: FleetAction = {
	...PAGE,
	id: "9",
	label:
		"Try the build with the new icons, and look at them on both home screens",
	kind: "app",
};
const READY: FleetWords = {
	hostId: "studio",
	workspaceId: "icons",
	id: "7",
	at: 1,
	state: "ready",
	person: "Maya Sample",
	network: "Signal",
	words: ["Both icons are ready.", "Want to look at them at six?"],
	files: [],
	sha256: "a".repeat(64),
	canSend: true,
	note: "",
};
const LONG = Array.from(
	{ length: 6 },
	(_, n) =>
		`${n + 1}. The blue icon goes out to everyone today, and the red one stays in the beta until you have looked at it on a small screen.`,
);
const LINES = Array.from(
	{ length: 30 },
	(_, n) => `Line ${n + 1} of the chat behind the card.`,
);

interface PaneProps {
	action: FleetAction;
	words: Partial<FleetWords> | null;
	isComing: boolean;
	count: number;
	hasReturn: boolean;
	hasKey: boolean;
	width: number;
	height: number;
	/** Something over the recipient, as a toast can be. */
	cover?: boolean;
	onSend: () => void;
	onOpen: () => void;
	onPutAway: () => void;
}

/** The card as the chat view draws it, over the messages and the box. */
function Pane({
	words,
	width,
	height,
	count,
	cover,
	onSend,
	...card
}: PaneProps) {
	const { action, isComing, hasReturn, hasKey, onOpen, onPutAway } = card;
	const [{ front, by }, setShown] = useState({ front: 0, by: 1 as 1 | -1 });
	const others = [PAGE, BUILD].filter(({ id }) => id !== action.id);
	const [away, setAway] = useState<readonly string[]>([]);
	const cards = [action, ...others]
		.slice(0, count)
		.filter(({ id }) => !away.includes(id));
	const isFirst = cards[front]?.id === action.id;
	const all = words && { ...READY, ...words, key: `7|${words.sha256}` };
	const view = isFirst ? all : null;
	const cardView = useCardView(view);
	return (
		<div
			data-theme-surface="chat"
			data-testid="pane"
			className="relative overflow-hidden bg-background text-sm"
			style={
				{
					width,
					height,
					"--card-room": `${height - 52}px`,
				} as CSSProperties
			}
		>
			{LINES.map((line) => (
				<p key={line}>{line}</p>
			))}
			{cover && (
				<div
					data-testid="cover"
					className="absolute inset-x-0 bottom-28 z-20 h-20 bg-muted"
				/>
			)}
			<div className="absolute inset-x-0 top-2 bottom-2 flex flex-col justify-end gap-2 px-3">
				<div
					className={`@container/cards isolate w-full shrink-0 ${FLEET_CHAT_WIDTH_CLASSNAME}`}
				>
					<FleetCardStack
						cards={cards}
						front={front}
						by={by}
						look={{
							words: view,
							fits: cardView.fits,
							canSend: view !== null && canSendWords(view) && cardView.fits,
							...{ isComing, isOpening: false, hasReturn, hasKey },
						}}
						frontRef={cardView.ref}
						// As the strip does, with nothing sent.
						onSend={(key, at) => {
							if (countsAsYes({ key, at, isCard: true })) onSend();
						}}
						isAimed={() => true}
						onOpen={onOpen}
						onTurn={(by) =>
							setShown(({ front }) => ({
								front: (front + by + cards.length) % cards.length,
								by,
							}))
						}
						onShow={(front) => setShown({ front, by: 1 })}
						onPutAway={() => {
							onPutAway();
							setAway([...away, cards[front]?.id ?? ""]);
							setShown({ front: 0, by: 1 });
						}}
						onReturnFocus={fn()}
					/>
				</div>
				<div
					className={`h-9 w-full shrink-0 rounded-[18px] border bg-popover px-4 leading-9 text-muted-foreground ${FLEET_CHAT_WIDTH_CLASSNAME}`}
				>
					Reply
				</div>
			</div>
		</div>
	);
}

const meta = {
	component: Pane,
	// The test runner's frame never has the focus that a yes needs.
	beforeEach: () => {
		const focus = spyOn(document, "hasFocus").mockReturnValue(true);
		return () => focus.mockRestore();
	},
	args: {
		action: ACTION,
		words: {},
		isComing: false,
		count: 1,
		hasReturn: true,
		hasKey: true,
		width: 620,
		height: 300,
		onSend: fn(),
		onOpen: fn(),
		onPutAway: fn(),
	},
} satisfies Meta<typeof Pane>;

export default meta;
type Story = StoryObj<typeof meta>;

const part = (root: HTMLElement, selector: string) => {
	const found = root.querySelector<HTMLElement>(selector);
	if (!found) throw new Error(`No ${selector}`);
	return found;
};
/** Every part of the card is inside it, and the card is inside the pane. */
async function expectFits(root: HTMLElement) {
	// It takes its size in the frame after its words.
	await wait(50);
	const card = part(root, "[data-fleet-open-card]");
	const box = card.getBoundingClientRect();
	const pane = part(root, "[data-testid=pane]").getBoundingClientRect();
	await expect(box.top).toBeGreaterThanOrEqual(pane.top);
	await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth);
	for (const button of card.querySelectorAll("button")) {
		const { left, right, bottom } = button.getBoundingClientRect();
		await expect(left).toBeGreaterThanOrEqual(box.left);
		await expect(right).toBeLessThanOrEqual(box.right);
		await expect(bottom).toBeLessThanOrEqual(box.bottom);
	}
}
/** The user can read all of who gets it. */
async function expectWholeRecipient(root: HTMLElement) {
	const recipient = part(root, "[data-fleet-recipient]");
	await expect(recipient.scrollHeight).toBeLessThanOrEqual(
		recipient.clientHeight,
	);
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const fits: Story["play"] = ({ canvasElement }) => expectFits(canvasElement);

export const Message: Story = {
	play: async ({ canvasElement, args }) => {
		await expectFits(canvasElement);
		await userEvent.click(part(canvasElement, "[data-fleet-card-open]"));
		await expect(args.onOpen).toHaveBeenCalledTimes(1);
		await expect(args.onSend).not.toHaveBeenCalled();
		await wait(600);
		await userEvent.click(part(canvasElement, "[data-fleet-send-words]"));
		await expect(args.onSend).toHaveBeenCalledTimes(1);
	},
};
export const OneOfThree: Story = { args: { count: 3 }, play: fits };
/** Each press puts another card in front, whole and in the same place, also while the last one still moves. */
export const Stepping: Story = {
	args: { count: 3, height: 340 },
	play: async ({ canvasElement, args }) => {
		const label = () =>
			part(canvasElement, "[data-fleet-open-card]").textContent ?? "";
		const step = (by: 1 | -1) =>
			userEvent.click(
				part(
					canvasElement,
					`[data-fleet-open-card] [data-fleet-card-step="${by}"]`,
				),
			);
		const foot = () =>
			Math.round(
				part(canvasElement, "[data-fleet-open-card]").getBoundingClientRect()
					.bottom,
			);
		await wait(700);
		const at = foot();
		await step(1);
		await expect(label()).toContain("2 of 3");
		await wait(120);
		await step(1);
		await expect(label()).toContain("3 of 3");
		await wait(120);
		await step(1);
		await expect(label()).toContain("1 of 3");
		await step(-1);
		await expect(label()).toContain("3 of 3");
		await wait(1_600);
		await expect(Math.abs(foot() - at)).toBeLessThanOrEqual(1);
		await expectFits(canvasElement);
		// A click on the edge of the one behind brings it up.
		const box = part(
			canvasElement,
			"[data-fleet-open-card]",
		).getBoundingClientRect();
		const behind = document.elementFromPoint(
			box.left + box.width / 2,
			box.bottom + 3,
		);
		await expect(behind?.closest("[data-fleet-card-behind]")).not.toBeNull();
		await userEvent.click(behind as Element);
		await expect(label()).toContain("1 of 3");
		// The words count again only once they rest where the user can read them.
		await wait(1_800);
		await userEvent.click(
			part(canvasElement, "[data-fleet-open-card] [data-fleet-send-words]"),
		);
		await expect(args.onSend).toHaveBeenCalledTimes(1);
	},
};
/** It goes from the app, however the user scrolls it here. */
const expectOnlyPeer = async (
	root: HTMLElement,
	{ onOpen, onSend }: PaneProps,
) => {
	const hasSend = () => root.querySelector("[data-fleet-send-words]") !== null;
	await expect(hasSend()).toBe(false);
	await expect(part(root, "[data-fleet-open-card]").textContent).toContain(
		"Send it in the app.",
	);
	const scroll = part(root, "[data-fleet-words-scroll]");
	for (const top of [scroll.scrollHeight, 0]) {
		scroll.scrollTo({ top });
		await wait(700);
		await expect(hasSend()).toBe(false);
	}
	await userEvent.click(part(root, "[data-fleet-card-open]"));
	await expect(onOpen).toHaveBeenCalledTimes(1);
	await expect(onSend).not.toHaveBeenCalled();
};
/** Shows whole, and one press sends it. */
const expectSends = async (root: HTMLElement, { onSend }: PaneProps) => {
	await wait(700);
	await userEvent.click(part(root, "[data-fleet-send-words]"));
	await expect(onSend).toHaveBeenCalledTimes(1);
};

export const LongMessage: Story = {
	args: { words: { words: LONG }, height: 520 },
	play: async ({ canvasElement, args }) => {
		await expectFits(canvasElement);
		await expectSends(canvasElement, args);
	},
};
export const TooLongMessage: Story = {
	args: { words: { words: LONG }, height: 360 },
	play: async ({ canvasElement, args }) => {
		await expectFits(canvasElement);
		await expectOnlyPeer(canvasElement, args);
	},
};
/** The one the user puts away shrinks whole, words and all, and takes no press as it goes. */
export const PutAway: Story = {
	args: { count: 2 },
	play: async ({ canvasElement, args }) => {
		await wait(700);
		const gone = part(canvasElement, "[data-fleet-open-card]");
		await userEvent.click(part(gone, "[data-fleet-card-away]"));
		await expect(args.onPutAway).toHaveBeenCalledTimes(1);
		await expect(
			part(canvasElement, "[data-fleet-open-card]").textContent,
		).toContain("Look at the icon page");
		await wait(80);
		if (gone.isConnected) {
			const { right } = gone.getBoundingClientRect();
			const button = part(gone, "button").getBoundingClientRect();
			await expect(button.right).toBeLessThanOrEqual(right);
			await expect(gone.querySelector("[inert]")).not.toBeNull();
		}
		await wait(900);
		await expect(gone.isConnected).toBe(false);
		await expectFits(canvasElement);
	},
};
/** A yes is for its files too, so their names have to show. */
export const TooManyFiles: Story = {
	args: {
		words: {
			words: ["Both icons are ready."],
			files: Array.from({ length: 14 }, (_, n) => `Icon ${n + 1}.png`),
		},
	},
	play: ({ canvasElement, args }) => expectOnlyPeer(canvasElement, args),
};
/** The pane cuts off the top of the card, and the name with it. */
export const ShortestPane: Story = {
	args: {
		...{ width: 300, height: 150, hasReturn: false },
		words: {
			person: "Everyone who has looked at the icons at every size so far",
			words: ["Ready."],
		},
	},
	play: ({ canvasElement, args }) => expectOnlyPeer(canvasElement, args),
};
export const UnderAToast: Story = {
	args: { cover: true },
	play: async ({ canvasElement, args }) => {
		await wait(700);
		await userEvent.click(part(canvasElement, "[data-fleet-send-words]"));
		await expect(args.onSend).not.toHaveBeenCalled();
		// What is over it says nothing about its length.
		await expect(canvasElement.textContent).not.toContain("Send it in the app.");
		part(canvasElement, "[data-testid=cover]").remove();
		await expectSends(canvasElement, args);
	},
};
/** A small thing in the middle of a line hides what it says too. */
export const UnderATooltip: Story = {
	args: { words: { words: LONG.slice(0, 2) } },
	play: async ({ canvasElement, args }) => {
		const message = part(canvasElement, "[data-fleet-message]");
		const { left, top } = message.getBoundingClientRect();
		const tip = document.createElement("div");
		tip.style.cssText = `position:fixed;left:${left + 90}px;top:${top + 2}px;width:40px;height:14px;background:#888;z-index:50`;
		document.body.append(tip);
		await wait(700);
		await userEvent.click(part(canvasElement, "[data-fleet-send-words]"));
		await expect(args.onSend).not.toHaveBeenCalled();
		tip.remove();
		await expectSends(canvasElement, args);
	},
};
export const RightToLeft: Story = {
	args: {
		width: 340,
		words: {
			person: "مايا",
			words: ["الأيقونتان جاهزتان. هل تريدين رؤيتهما في السادسة مساء اليوم؟"],
		},
	},
	play: async ({ canvasElement, args }) => {
		await expectFits(canvasElement);
		await expectSends(canvasElement, args);
	},
};
export const LongMessageInAShortPane: Story = {
	args: { words: { words: LONG }, height: 210 },
	play: async ({ canvasElement, args }) => {
		await expectFits(canvasElement);
		await expectOnlyPeer(canvasElement, args);
	},
};
export const NarrowPane: Story = {
	args: {
		width: 300,
		count: 2,
		words: { person: "Maximiliana Sample-Featherstonehaugh" },
	},
	play: async ({ canvasElement, args }) => {
		await expectFits(canvasElement);
		await expectWholeRecipient(canvasElement);
		await expectSends(canvasElement, args);
	},
};
export const NameTooLongToRead: Story = {
	args: {
		width: 300,
		height: 360,
		words: { person: "Everyone who has looked at the icons so far ".repeat(6) },
	},
	play: async ({ canvasElement, args }) => {
		await expectFits(canvasElement);
		await expectOnlyPeer(canvasElement, args);
	},
};
export const Getting: Story = {
	args: { words: null, isComing: true, hasReturn: false },
	play: fits,
};
export const Sending: Story = {
	args: { words: { state: "sending", canSend: false } },
	play: fits,
};
export const Sent: Story = {
	args: { words: { state: "sent", canSend: false } },
	play: fits,
};
export const Refused: Story = {
	args: {
		words: { state: "refused", canSend: false, note: "Maya wrote since." },
	},
	play: fits,
};
export const Page: Story = {
	args: { action: PAGE, words: null, height: 200 },
	play: fits,
};
export const PageBesideAnAnswer: Story = {
	args: { action: PAGE, words: null, height: 200, hasReturn: false },
	play: fits,
};
export const NarrowPageOfTwo: Story = {
	args: {
		...{ words: null, height: 200, width: 300, count: 2 },
		action: { ...PAGE, label: "Look at the icons at every size they come in" },
	},
	play: fits,
};
export const StepOnIPhone: Story = {
	args: {
		action: { ...PAGE, kind: "step", label: "Unlock your iPhone" },
		...{ words: null, height: 200 },
	},
	play: fits,
};
