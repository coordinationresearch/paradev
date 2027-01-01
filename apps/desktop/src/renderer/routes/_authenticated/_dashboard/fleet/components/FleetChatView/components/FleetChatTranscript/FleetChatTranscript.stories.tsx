import type { Meta, StoryObj } from "@storybook/react-vite";
import type { SessionSnapshot } from "@superset/chat/core";
import {
	PromptInput,
	PromptInputProvider,
} from "@superset/ui/ai-elements/prompt-input";
import type { TiptapEditorHTMLElement } from "@tiptap/core";
import { type ComponentProps, useCallback, useRef, useState } from "react";
import { expect, fn, spyOn, userEvent, waitFor, within } from "storybook/test";
import { prepareSidebarStory } from "../../../../../components/DashboardSidebar/storybook/prepareSidebarStory";
import { freezeNow } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/ToolCallRow/fixtures";
import { finishAnimations } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/ToolCallRow/storyChecks";
import {
	STORY_HOST_FILES,
	StoryWorkspaceTrpcProvider,
} from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/fixtureProviders";
import {
	ChatScript,
	LONG_TEXT,
	longChat,
	outboxEntry,
	STORY_WORKSPACE_ID,
	STORY_WORKTREE,
} from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/fixtures";
import { TiptapPromptEditor } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/components/TerminalRichInput/components/TiptapPromptEditor";
import { draftOf } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/components/TerminalRichInput/terminalDrafts";
import { fleetPageClient } from "../../../../utils/fleetPageClient";
import { LinkedSessionsFrame } from "../../../FleetLinkedSessions/storybook/LinkedSessionsFrame";
import { useMessageArrows } from "../../hooks/useMessageArrows";
import { FleetChatTranscript } from "./FleetChatTranscript";

function twoTurns(
	last: "completed" | "running",
	reply = "Done. A second build takes 50 seconds.",
) {
	const chat = new ChatScript();
	chat.turn();
	chat.user("Why does the build take four minutes?");
	chat.agent("I'll time each step first.");
	chat.tool({ title: "bun run build", toolKind: "execute", toolName: "Bash" });
	chat.agent("The icons are drawn again every time. Checking the cache.");
	chat.tool({
		title: "Read scripts/icons.ts",
		toolKind: "read",
		toolName: "Read",
		locations: [{ path: "scripts/icons.ts" }],
	});
	chat.agent(
		"The icon step has no cache, and it takes **three** of the four minutes.",
	);
	chat.turn(last);
	chat.user("Add one.");
	chat.agent("Adding a cache keyed on the icon files.");
	chat.tool({
		title: "Edit scripts/icons.ts",
		toolKind: "edit",
		toolName: "Edit",
		locations: [{ path: "scripts/icons.ts" }],
	});
	if (last === "completed") chat.agent(reply);
	return chat;
}

const IN_PROGRESS = twoTurns("running");

const meta = {
	component: FleetChatTranscript,
	args: {
		chatId: "story",
		snapshot: twoTurns("completed").snapshot(),
		outbox: [],
		hasOlder: false,
		onLoadOlder: async () => false,
		isActive: true,
		onCloseFind: fn(),
		workspaceId: STORY_WORKSPACE_ID,
		worktreePath: STORY_WORKTREE,
		onOpenFile: fn(),
	},
	decorators: [
		(Story) => (
			<StoryWorkspaceTrpcProvider answers={STORY_HOST_FILES}>
				<div className="flex h-[640px] flex-col">
					<Story />
				</div>
			</StoryWorkspaceTrpcProvider>
		),
	],
} satisfies Meta<typeof FleetChatTranscript>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FinishedTurns: Story = {
	play: async ({ canvasElement }) => {
		const chat = within(canvasElement);
		await chat.findByText(/A second build takes 50 seconds/);
		const early = "I'll time each step first.";
		expect(chat.queryByText(early)).toBeNull();
		const [work] = await chat.findAllByRole("button", { expanded: false });
		if (work) await userEvent.click(work);
		await waitFor(() => expect(chat.getByText(early)).toBeVisible());
	},
};

const CLOSED = twoTurns(
	"completed",
	"A second build takes **50 seconds**.\n\nReview: try a build, and `scripts/icons.ts` if you want the reason.",
);
const workedFor = (snapshot: SessionSnapshot, minutes: number) => ({
	...snapshot,
	turns: new Map(
		[...snapshot.turns].map(([id, turn]) => [
			id,
			{ ...turn, completedAtMs: turn.startedAtMs + minutes * 60_000 },
		]),
	),
});
const stageCard = (root: HTMLElement) =>
	root.querySelector<HTMLElement>("[data-stage-card]");

/** The reply's last line is a card, once. */
export const ClosingCard: Story = {
	args: { snapshot: CLOSED.snapshot() },
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(stageCard(canvasElement)).toHaveTextContent("Try a build"),
		);
		expect(within(canvasElement).queryByText(/^Review: try/)).toBeNull();
	},
};

const WITH_PURPOSE = twoTurns(
	"completed",
	"What this session is for: you asked for a faster build. A second one takes **50 seconds**.\n\nReview: is that fast enough?",
);

/** What the session is for moves from the reply's first line to its card. */
export const ClosingCardWithPurpose: Story = {
	args: { snapshot: WITH_PURPOSE.snapshot() },
	play: async ({ canvasElement }) => {
		const chat = within(canvasElement);
		await waitFor(() =>
			expect(stageCard(canvasElement)).toHaveTextContent(
				"You asked for a faster build.",
			),
		);
		expect(chat.queryByText(/What this session is for/)).toBeNull();
		expect(chat.getAllByText(/asked for a faster build/)).toHaveLength(1);
		expect(chat.getByText(/A second one takes/)).toBeVisible();
	},
};

/** It stays a card once the user answers it. */
export const ClosingCardAnswered: Story = {
	args: {
		snapshot: CLOSED.snapshot(),
		outbox: [outboxEntry("Looks good.", "queued", "sent")],
	},
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText("Looks good.");
		expect(stageCard(canvasElement)).toHaveTextContent("Try a build");
		expect(within(canvasElement).queryByText(/^Review: try/)).toBeNull();
	},
};

function sentTogether() {
	const chat = twoTurns("completed");
	chat.turn();
	chat.user("Need it added to the screen share asap");
	chat.user("that should've come first");
	chat.user("https://example.com/build-times shows the old numbers");
	chat.agent("On it: the screen share first, then the rest.");
	return chat;
}

const hisBubbles = (root: HTMLElement) =>
	[...root.querySelectorAll<HTMLElement>("[data-fleet-bubble]")].map(
		(bubble) => ({
			box: bubble.getBoundingClientRect(),
			fill: bubble.querySelector("[data-bubble-fill]")?.getBoundingClientRect(),
		}),
	);

/** Messages the user sent together sit 4 px apart, and the last one alone has the tail. */
export const SentTogether: Story = {
	args: {
		snapshot: sentTogether().snapshot(),
		outbox: [outboxEntry("and the fonts", "queued", "sent-1")],
	},
	beforeEach: () => freezeNow(sentTogether().later(5)),
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText("and the fonts");
		const bubbles = hisBubbles(canvasElement);
		const hangs = bubbles.map(({ box, fill }) =>
			Math.round((fill?.bottom ?? 0) - box.bottom),
		);
		expect(hangs).toEqual([6, 6, 0, 0, 6, 6]);
		const [first, second, third] = bubbles.slice(2);
		expect((second?.box.top ?? 0) - (first?.box.bottom ?? 0)).toBeCloseTo(4, 0);
		expect((third?.box.top ?? 0) - (second?.box.bottom ?? 0)).toBeCloseTo(4, 0);
	},
};

function threeReplies() {
	const chat = twoTurns(
		"completed",
		'Icons are cached, so a second build takes 50 seconds.\n\nReview: the page "Icon cache: verify" shows both builds.',
	);
	chat.turn();
	chat.user("Why is it still slow?");
	chat.agent("The fonts were copied twice.\n\nQuick: drop the old fonts?");
	chat.turn("running");
	chat.user("Yes.");
	chat.agent("Dropping them.");
	return chat;
}
const ANSWERED = threeReplies();

/** Every finished reply keeps its card, and its page, while the agent works on. */
export const ClosingCardsKept: Story = {
	beforeEach: () => {
		spyOn(fleetPageClient, "list").mockResolvedValue({
			ok: true,
			value: [
				{
					page: "icon-cache",
					title: "Icon cache: verify",
					latest: 1,
					updatedAt: null,
				},
			],
		});
		return freezeNow(ANSWERED.later(12));
	},
	args: { snapshot: ANSWERED.snapshot() },
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText("Dropping them.");
		const cards = canvasElement.querySelectorAll("[data-stage-card]");
		expect(cards).toHaveLength(2);
		await waitFor(() =>
			expect(
				within(cards[0] as HTMLElement).getByRole("button", {
					name: "Icon cache: verify",
				}),
			).toBeVisible(),
		);
		expect(cards[1]).toHaveTextContent("Drop the old fonts?");
	},
};

function editing(count: number, reply: string, chat = new ChatScript()) {
	chat.turn();
	chat.user("Cache the icons.");
	chat.tool({
		title: "Edit the icon scripts",
		toolKind: "edit",
		toolName: "Edit",
		content: Array.from({ length: count }, (_, index) => ({
			type: "diff" as const,
			path: `${STORY_WORKTREE}/scripts/icons-${index + 1}.ts`,
			oldText: "draw();\n",
			newText: "if (!cached()) draw();\nkeep();\n",
		})),
	});
	chat.agent(reply);
	return chat;
}
const CHANGED = editing(
	9,
	"Icons are cached now.\n\nReview: does the second build look the same?",
	editing(2, "The icon step has a cache."),
);

/** What a turn changed is a count: on its reply's card, or beside the time of a reply without one. */
export const FilesAsACount: Story = {
	args: { snapshot: workedFor(CHANGED.snapshot(), 14) },
	play: async ({ canvasElement }) => {
		const chat = within(canvasElement);
		const count = await chat.findByRole("button", { name: "9 files" });
		const card = stageCard(canvasElement) as HTMLElement;
		expect(card).toContainElement(count);
		const worked = within(card).getByText(/^Worked for /);
		expect(worked.getBoundingClientRect().right).toBeLessThan(
			count.getBoundingClientRect().left,
		);
		expect(
			count.getBoundingClientRect().left - worked.getBoundingClientRect().right,
		).toBeLessThan(24);
		expect(chat.getAllByRole("button", { name: "2 files" })).toHaveLength(1);
		expect(chat.queryByText("icons-9.ts")).toBeNull();
		await userEvent.click(count);
		await waitFor(() => expect(chat.getByText("icons-9.ts")).toBeVisible());
		expect(chat.queryByText(/Edited 9 files/)).toBeNull();
		await userEvent.click(count);
		await waitFor(() => expect(chat.queryByText("icons-9.ts")).toBeNull());
	},
};

/** The card has how long the turn took and Copy, so its age shows once and no line follows it. */
export const ClosingCardFoot: Story = {
	args: { snapshot: workedFor(WITH_PURPOSE.snapshot(), 14) },
	play: async ({ canvasElement }) => {
		const chat = within(canvasElement);
		await chat.findByText(/A second one takes/);
		const card = stageCard(canvasElement) as HTMLElement;
		const copy = within(card).getByRole("button", { name: "Copy response" });
		expect(copy).toHaveTextContent(/^$/);
		await userEvent.hover(copy);
		expect(await within(document.body).findByRole("tooltip")).toHaveTextContent(
			"Copy response",
		);
		const inCard = within(card).getAllByText(/^Worked for /);
		expect(inCard).toHaveLength(1);
		expect(chat.getAllByRole("button", { name: "Copy response" })).toHaveLength(
			canvasElement.querySelectorAll("[data-reply-id]").length,
		);
		const write = spyOn(navigator.clipboard, "writeText").mockResolvedValue(
			undefined,
		);
		await userEvent.click(copy);
		await waitFor(() =>
			expect(write).toHaveBeenCalledWith(
				expect.stringMatching(
					/^What this session is for: [\s\S]*Review: is that fast enough\?$/,
				),
			),
		);
	},
};

/** Where the newest turn's work is now, from its Mac. */
function whereIs(where: object): Story["decorators"] {
	return (Story) => (
		<StoryWorkspaceTrpcProvider
			answers={{ ...STORY_HOST_FILES, "terminalAgents.turnWhere": () => where }}
		>
			<div className="flex h-[640px] flex-col">
				<Story />
			</div>
		</StoryWorkspaceTrpcProvider>
	);
}

export const LandedAndInstalled: Story = {
	args: { snapshot: CHANGED.snapshot() },
	decorators: whereIs({
		landed: { state: "yes" },
		mac: { state: "yes" },
		phone: { state: "no" },
	}),
	play: async ({ canvasElement }) => {
		const chat = within(canvasElement);
		const landed = await chat.findByText("Landed");
		expect(stageCard(canvasElement)).toContainElement(landed);
		expect(chat.getByText("On your Mac")).toBeVisible();
		expect(chat.getByText("iPhone: waiting")).toBeVisible();
		expect(chat.getAllByText("Landed")).toHaveLength(1);
	},
};

export const NotLanded: Story = {
	args: { snapshot: CHANGED.snapshot() },
	decorators: whereIs({ landed: { state: "no" } }),
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText("Not landed");
	},
};

export const FilesOpened: Story = {
	args: { snapshot: CHANGED.snapshot() },
	play: async ({ canvasElement }) => {
		const count = within(canvasElement).findByRole("button", {
			name: "9 files",
		});
		await userEvent.click(await count);
	},
};

export const TurnInProgress: Story = {
	beforeEach: () => freezeNow(IN_PROGRESS.later(12)),
	args: {
		snapshot: IN_PROGRESS.snapshot(),
		outbox: [outboxEntry("Then time it again.", "queued", "sent")],
	},
};

const TESTED = new ChatScript();
TESTED.turn();
TESTED.user("Do the billing tests pass?");
TESTED.agent("Running them.");
TESTED.tool({
	title: "bun test packages/billing",
	toolKind: "execute",
	toolName: "Bash",
	content: [
		{
			type: "text",
			text: Array.from(
				{ length: 24 },
				(_, invoice) => `✓ invoice ${invoice + 1} totals match the invoices`,
			).join("\n"),
		},
	],
});
TESTED.agent("All 24 pass.");

/** In a chat that fits its pane, a step stays under the pointer on every frame while it opens past the lower edge and closes. */
export const OpenedStepStays: Story = {
	args: { snapshot: TESTED.snapshot() },
	decorators: [
		(Story) => (
			<div className="flex h-[440px] flex-col [--chat-box:72px]">
				<Story />
			</div>
		),
	],
	play: async ({ canvasElement }) => {
		const chat = within(canvasElement);
		await userEvent.click(
			await chat.findByRole("button", { name: /ran 1 command/i }),
		);
		const step = await chat.findByRole("button", {
			name: /bun test packages\/billing/,
		});
		await finishAnimations(canvasElement);
		const viewport = canvasElement.querySelector("[data-chat-viewport]");
		if (!viewport) throw new Error("No chat");
		expect(viewport.scrollHeight).toBe(viewport.clientHeight);
		const tops = new Set<number>();
		let isWatching = true;
		const watch = () => {
			tops.add(step.getBoundingClientRect().top);
			if (isWatching) requestAnimationFrame(watch);
		};
		watch();
		try {
			await userEvent.click(step);
			await finishAnimations(canvasElement);
			await waitFor(() =>
				expect(viewport.scrollHeight).toBeGreaterThan(
					viewport.clientHeight + 24,
				),
			);
			await new Promise((done) => setTimeout(done, 100));
			await userEvent.click(step);
			await finishAnimations(canvasElement);
			await waitFor(() =>
				expect(viewport.scrollHeight).toBe(viewport.clientHeight),
			);
			await new Promise((done) => setTimeout(done, 100));
		} finally {
			isWatching = false;
		}
		expect([...tops]).toHaveLength(1);
	},
};

/** The same without motion, as under Reduce motion: the whole step is there in one frame. */
export const OpenedStepStaysWithoutMotion: Story = {
	...OpenedStepStays,
	decorators: [
		(Story) => (
			<div className="flex h-[440px] flex-col [--chat-box:72px] [&_.chat-fold]:animate-none!">
				<Story />
			</div>
		),
	],
};

/** The last message stays in sight above a message box that grows, until the user scrolls up. */
export const UnderGrowingBox: Story = {
	decorators: [
		(Story) => (
			<div data-room="" className="flex h-[260px] flex-col">
				<Story />
			</div>
		),
	],
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText(/A second build takes 50 seconds/);
		const room = canvasElement.querySelector<HTMLElement>("[data-room]");
		const chat = canvasElement.querySelector("[data-chat-viewport]");
		if (!room || !chat) throw new Error("No chat");
		const left = () => chat.scrollHeight - chat.clientHeight - chat.scrollTop;
		const box = (height: number) =>
			room.style.setProperty("--chat-box", `${height}px`);
		box(72);
		await waitFor(() => expect(left()).toBeLessThan(2));
		const before = chat.scrollHeight;
		box(152);
		await waitFor(() => expect(chat.scrollHeight).toBe(before + 80));
		await waitFor(() => expect(left()).toBeLessThan(2));
		chat.dispatchEvent(new WheelEvent("wheel", { deltaY: -60, bubbles: true }));
		chat.scrollTop -= 60;
		await waitFor(() => expect(left()).toBeGreaterThan(50));
		const at = chat.scrollTop;
		box(192);
		await waitFor(() => expect(chat.scrollHeight).toBe(before + 120));
		await new Promise(requestAnimationFrame);
		await new Promise(requestAnimationFrame);
		expect(chat.scrollTop).toBe(at);
	},
};

const WALKED = twoTurns("completed");
const BOX = "form [contenteditable='true']";

/** The chat over its message box, joined as FleetChatView joins them. */
function ChatWithBox({
	isThere = true,
	...props
}: ComponentProps<typeof FleetChatTranscript> & { isThere?: boolean }) {
	const rootRef = useRef<HTMLDivElement | null>(null);
	const focusBox = useCallback(() => {
		rootRef.current
			?.querySelector<TiptapEditorHTMLElement>(BOX)
			?.editor?.view.focus();
	}, []);
	const { transcriptRef, onKeyDown, leaveMessages } = useMessageArrows(
		"story-terminal",
		focusBox,
	);
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: stands in for the chat view
		<div
			ref={rootRef}
			className="flex min-h-0 flex-1 flex-col"
			onKeyDown={onKeyDown}
		>
			{isThere && (
				<FleetChatTranscript
					{...props}
					onLeaveMessages={leaveMessages}
					ref={transcriptRef}
				/>
			)}
			<PromptInputProvider>
				<PromptInput onSubmit={() => {}}>
					<TiptapPromptEditor
						cwd={STORY_WORKTREE}
						searchFiles={async () => []}
						slashCommands={[]}
						placeholder="Reply"
					/>
				</PromptInput>
			</PromptInputProvider>
		</div>
	);
}

async function boxOf(root: HTMLElement) {
	const box = await waitFor(() => {
		const found = root.querySelector<HTMLElement>(BOX);
		if (!found) throw new Error("The box isn't ready");
		return found;
	});
	await userEvent.click(box);
	return box;
}

const press = async (keys: string, words: RegExp | string) => {
	await userEvent.keyboard(keys);
	await waitFor(() => {
		expect(document.activeElement).toHaveAttribute("data-walked");
		expect(document.activeElement).toHaveTextContent(words);
	});
};

/** ↑ leaves the box for the newest message, and the arrows go on from there. */
export const ArrowsThroughMessages: Story = {
	args: { snapshot: WALKED.snapshot() },
	render: (args) => <ChatWithBox {...args} />,
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText(/A second build takes 50 seconds/);
		const box = await boxOf(canvasElement);
		await press("{ArrowUp}", /A second build/);
		await press("{Shift>}{ArrowUp}{/Shift}", "Add one.");
		await expect(
			document.activeElement?.querySelector("[data-bubble-fill]"),
		).toHaveStyle({ backgroundColor: "rgb(180, 79, 0)" });
		await press("{Shift>}{ArrowUp}{/Shift}", /take four minutes/);
		const lastRow = document.activeElement;
		await userEvent.keyboard("{ArrowUp}");
		expect(document.activeElement).toBe(lastRow);
		await press("{Shift>}{ArrowDown}{/Shift}", "Add one.");
		await press("{ArrowUp}", /icon step has no cache/);
		await userEvent.keyboard("{Escape}");
		expect(box).toHaveFocus();
		await press("{ArrowUp}", /A second build/);
		await userEvent.keyboard("{ArrowDown}");
		expect(box).toHaveFocus();
		expect(canvasElement.querySelector("[data-walked]")).toBeNull();
	},
};

/** Return opens a step, C copies, E brings the user's words back, and other letters go to the box. */
export const KeysOnAMessage: Story = {
	args: { snapshot: WALKED.snapshot() },
	render: (args) => <ChatWithBox {...args} />,
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText(/A second build takes 50 seconds/);
		const { textStore } = draftOf("story-terminal");
		textStore.set("");
		const box = await boxOf(canvasElement);
		await press("{ArrowUp}", /A second build/);
		const copy = spyOn(navigator.clipboard, "writeText").mockResolvedValue();
		await userEvent.keyboard("c");
		await waitFor(() =>
			expect(copy.mock.lastCall?.[0]).toMatch(/A second build/),
		);
		await userEvent.keyboard("{ArrowUp}");
		const work = document.activeElement as HTMLElement;
		const fold = work.querySelector("[aria-expanded]");
		expect(fold).toHaveAttribute("aria-expanded", "false");
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(fold).toHaveAttribute("aria-expanded", "true"));
		expect(work).toHaveFocus();
		await press("{Shift>}{ArrowUp}{/Shift}", "Add one.");
		await userEvent.keyboard("e");
		expect(box).toHaveFocus();
		expect(textStore.get()).toBe("Add one.");
		await press("{ArrowUp}", /A second build/);
		await userEvent.keyboard("hi");
		expect(box).toHaveFocus();
		expect(box).toHaveTextContent("hi");
	},
};

const TWO_REPLIES = new ChatScript();
TWO_REPLIES.turn();
TWO_REPLIES.user("Add a cache.");
TWO_REPLIES.agent("Adding one cache.");
TWO_REPLIES.agent("Review: is that fast enough?");

const withFirstWords = (snapshot: SessionSnapshot, text: string) => {
	const items = new Map(snapshot.items);
	for (const [id, stored] of items) {
		const { item } = stored;
		if ("text" in item && item.text === "Adding one cache.")
			items.set(id, { ...stored, item: { ...item, text } as typeof item });
	}
	return { ...snapshot, items };
};

/** Copy takes the turn's words as they are now, not as they were when its card was drawn. */
export const CopyAfterAnEarlierReplyChanged: Story = {
	args: { snapshot: TWO_REPLIES.snapshot() },
	render: function Changing(args) {
		const [snapshot, setSnapshot] = useState(args.snapshot);
		return (
			<>
				<button
					onClick={() =>
						setSnapshot(withFirstWords(args.snapshot, "Adding two caches."))
					}
					type="button"
				>
					Change
				</button>
				<FleetChatTranscript {...args} snapshot={snapshot} />
			</>
		);
	},
	play: async ({ canvasElement }) => {
		const chat = within(canvasElement);
		await chat.findByText(/Adding one cache/);
		await userEvent.click(chat.getByRole("button", { name: "Change" }));
		const write = spyOn(navigator.clipboard, "writeText").mockResolvedValue(
			undefined,
		);
		const card = within(stageCard(canvasElement) as HTMLElement);
		await userEvent.click(card.getByRole("button", { name: "Copy response" }));
		await waitFor(() =>
			expect(write).toHaveBeenCalledWith(
				expect.stringContaining("Adding two caches."),
			),
		);
	},
};

/** C copies a whole reply from its card. */
export const CopyKeyOnACard: Story = {
	args: { snapshot: WITH_PURPOSE.snapshot() },
	render: (args) => <ChatWithBox {...args} />,
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText(/A second one takes/);
		await boxOf(canvasElement);
		await press("{ArrowUp}", /A second one takes/);
		const copy = spyOn(navigator.clipboard, "writeText").mockResolvedValue();
		await userEvent.keyboard("c");
		await waitFor(() =>
			expect(copy.mock.lastCall?.[0]).toMatch(/^What this session is for: /),
		);
	},
};

/** On any line but the first, ↑ moves through the user's words. */
export const ArrowsInAMessageHeWrites: Story = {
	args: { snapshot: WALKED.snapshot() },
	render: (args) => <ChatWithBox {...args} />,
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText(/A second build takes 50 seconds/);
		const box = await boxOf(canvasElement);
		await userEvent.keyboard("one{Shift>}{Enter}{/Shift}two");
		await userEvent.keyboard("{ArrowUp}");
		expect(box).toHaveFocus();
		const { editor } = box as TiptapEditorHTMLElement;
		editor?.commands.setTextSelection(2);
		await press("{ArrowUp}", /A second build/);
	},
};

/** A first message that couldn't be sent takes the chat with it, and the keyboard goes back to the box. */
export const TheChatGoesWhileHeIsInIt: Story = {
	args: { snapshot: WALKED.snapshot() },
	render: function Render(args) {
		const [isThere, setIsThere] = useState(true);
		return (
			<>
				<ChatWithBox {...args} isThere={isThere} />
				<button type="button" onClick={() => setIsThere(false)}>
					Take the chat away
				</button>
			</>
		);
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByText(/A second build takes 50 seconds/);
		const box = await boxOf(canvasElement);
		await press("{ArrowUp}", /A second build/);
		canvas.getByText("Take the chat away").click();
		await waitFor(() => expect(box).toHaveFocus());
	},
};

const tall = longChat();
tall.turn();
tall.user("Explain it all.");
tall.agent(Array.from({ length: 12 }, () => LONG_TEXT).join("\n\n"));
const LONG = tall.snapshot();

/** The message the user is on stays in the middle of a long chat, and one taller than the view is read before the next. */
export const ArrowsInALongChat: Story = {
	args: { snapshot: LONG },
	render: (args) => <ChatWithBox {...args} />,
	play: async ({ canvasElement }) => {
		const chat = await waitFor(() => {
			const found = canvasElement.querySelector("[data-chat-viewport]");
			if (!found?.querySelector("[data-message-id]"))
				throw new Error("No chat");
			return found;
		});
		await boxOf(canvasElement);
		await userEvent.keyboard("{ArrowUp}");
		const reply = document.activeElement;
		expect(reply).toHaveAttribute("data-walked");
		await userEvent.keyboard("{ArrowUp}");
		expect(document.activeElement).toBe(reply);
		await press("{Shift>}{ArrowUp}{/Shift}", "Explain it all.");
		for (let jump = 0; jump < 60; jump++)
			await userEvent.keyboard("{Shift>}{ArrowUp}{/Shift}");
		await waitFor(() => {
			const row = document.activeElement?.getBoundingClientRect();
			const view = chat.getBoundingClientRect();
			expect(document.activeElement).toHaveAttribute("data-walked");
			expect(row?.top).toBeGreaterThan(view.top + view.height / 3 - 6);
			expect(row?.bottom).toBeLessThan(view.top + (view.height * 2) / 3 + 6);
		});
	},
};

const LINKED = twoTurns("completed");

/** Where another session came up, between what was said before and after it. */
export const LinkedSession: Story = {
	args: { snapshot: LINKED.snapshot() },
	beforeEach: () => prepareSidebarStory(),
	render: (args) => {
		const [first] = [...args.snapshot.turns.values()];
		const at = (first?.startedAtMs ?? 0) + 1;
		return (
			<LinkedSessionsFrame
				links={[
					{
						from: "icons",
						to: STORY_WORKSPACE_ID,
						at,
						kind: "mention",
						text: "ask the build session why it is slow",
					},
				]}
			>
				<FleetChatTranscript {...args} />
			</LinkedSessionsFrame>
		);
	},
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(canvasElement.querySelector("[data-link-card]")).toHaveTextContent(
				"ask the build session why it is slow",
			),
		);
		expect(canvasElement).not.toHaveTextContent("Unsupported item");
	},
};
