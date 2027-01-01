import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	type ComponentProps,
	useEffect,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { getDefaultTerminalAppearance } from "renderer/lib/terminal/appearance";
import { savedCopies } from "renderer/lib/terminal/saved-copies-files";
import { terminalRuntimeRegistry as registry } from "renderer/lib/terminal/terminal-runtime-registry";
import type { WaitingMessage } from "shared/types/waiting-messages";
import {
	expect,
	fireEvent,
	fn,
	userEvent,
	waitFor,
	within,
} from "storybook/test";
import {
	STORY_HOST_FILES,
	StoryWorkspaceTrpcProvider,
} from "../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/fixtureProviders";
import {
	ChatScript,
	STORY_WORKSPACE_ID,
	STORY_WORKTREE,
} from "../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/fixtures";
import { draftOf } from "../../../workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/components/TerminalRichInput/terminalDrafts";
import { seenEvents } from "../../hooks/useTerminalChat/seenEvents";
import { keptChats } from "../../utils/keptChats";
import { useWaitingMessagesStore } from "../../utils/waitingMessages";
import { PaneMessageBox } from "../FleetLivePane/components/PaneMessageBox";
import { useMessageBox } from "../FleetLivePane/useMessageBox";
import { FleetChatView } from "./FleetChatView";

const ID = "story-chat-away";
const SAVED_AT = Date.UTC(2026, 11, 30, 17, 0);
const STOPPED_AT = 1;
const HOST = "Studio32";
const LINE = "─".repeat(80);
const SCREEN = [LINE, "❯\u00a0", LINE, "  ? for shortcuts"].join("\r\n");

type Agent = ComponentProps<typeof FleetChatView>["agent"];

const AGENT = {
	terminalId: ID,
	agentId: "claude",
	agentSessionId: "s1",
	lastEventType: "Stop",
	lastEventAt: STOPPED_AT,
} as Agent;

function chatSoFar() {
	const chat = new ChatScript();
	chat.turn();
	chat.user("Why does the build take four minutes?");
	chat.agent(
		"The icon step has no cache. It takes **three** of the four minutes, and it draws every icon again on each build.",
	);
	chat.turn();
	chat.user("Add one, keyed on the files the icons are drawn from.");
	chat.agent(
		"Added. A build with nothing changed skips the icon step, and takes 50 seconds.",
	);
	return chat.snapshot();
}

type Store = ReturnType<typeof useWaitingMessagesStore.getState>;

/** Storybook has no main process to answer. */
const setWaiting = (message: Omit<WaitingMessage, "rev" | "changedAt">) =>
	useWaitingMessagesStore.setState({
		messages: { [ID]: { ...message, rev: 1, changedAt: SAVED_AT } },
	});
const queueAsMain: Store["queue"] = async (target, text, read) => {
	if (useWaitingMessagesStore.getState().messages[ID]) return "behind";
	setWaiting({ ...target, text, read, status: "waiting" });
	return "queued";
};
const submitAsMain: Store["submit"] = (target, text, read) =>
	setWaiting({ ...target, text, read, status: "waiting" });
const takeTurnAsMain: Store["takeTurn"] = async () => {
	const status = useWaitingMessagesStore.getState().messages[ID]?.status;
	return status === "waiting" || status === "sending" ? null : 1;
};
const discardAsMain: Store["discard"] = () =>
	useWaitingMessagesStore.setState({ messages: {} });
const takeBackAsMain: Store["takeBack"] = async () => {
	const text = useWaitingMessagesStore.getState().messages[ID]?.text ?? null;
	useWaitingMessagesStore.setState({ messages: {} });
	return text;
};

/** A chat whose Mac stopped answering, over its terminal, as a pane has them. */
function ChatOnAnAwayMac({
	message = null,
	width = 720,
	seenEventAt = STOPPED_AT,
	queue = queueAsMain,
	takeBack = takeBackAsMain,
}: {
	message?: Pick<WaitingMessage, "text" | "status" | "read" | "why"> | null;
	width?: number;
	seenEventAt?: number;
	queue?: Store["queue"];
	takeBack?: Store["takeBack"];
}) {
	const container = useRef<HTMLDivElement>(null);
	const focusRef = useRef<(() => void) | null>(null);
	const [isRead, setIsRead] = useState(false);
	useEffect(() => {
		draftOf(ID).textStore.set("");
		seenEvents.set(ID, seenEventAt);
		useWaitingMessagesStore.setState({
			queue,
			submit: submitAsMain,
			takeTurn: takeTurnAsMain,
			endTurn: async () => {},
			takeBack,
			discard: discardAsMain,
			messages: message
				? {
						[ID]: {
							...message,
							terminalId: ID,
							workspaceId: STORY_WORKSPACE_ID,
							hostId: "story-host",
							sessionId: "s1",
							rev: 1,
							changedAt: SAVED_AT,
						},
					}
				: {},
		});
		savedCopies.setSignedIn(true);
		savedCopies.setAgents(STORY_WORKSPACE_ID, [AGENT], SAVED_AT);
		savedCopies.save(ID, {
			buffer: SCREEN,
			currentAt: SAVED_AT,
			cols: 80,
			rows: 16,
			anchor: null,
			proven: true,
		});
		void keptChats
			.read(ID, async () => ({
				file: "one",
				snapshot: chatSoFar(),
				start: 0,
				turn: 0,
				end: 1,
				hasOlder: false,
				loose: [],
			}))
			.then(() => setIsRead(true));
		if (!container.current) return;
		registry.mount(ID, container.current, getDefaultTerminalAppearance(), ID, {
			held: true,
		});
		return () => registry.release(ID);
	}, [message, seenEventAt, queue, takeBack]);
	const copy = useSyncExternalStore(
		(listener) => registry.onSavedCopyChange(ID, listener),
		() => registry.getSavedCopy(ID),
	);
	const { capture, hasWaited, ...messages } = useMessageBox({
		terminalId: ID,
		paneId: ID,
		workspaceId: STORY_WORKSPACE_ID,
		hostId: "story-host",
		copy,
		attached: true,
		canWait: true,
		showsTerminal: true,
		afterMs: 0,
	});
	return (
		<div
			className="chat-over-strip relative flex h-[480px] max-w-full flex-col overflow-hidden bg-background p-2 text-foreground text-sm"
			style={{ width }}
			{...capture}
		>
			<PaneMessageBox hostName={HOST} {...messages}>
				<div className="relative min-h-0 flex-1">
					<div ref={container} className="h-full w-full" inert />
					{isRead && (
						<FleetChatView
							hostId="story-host"
							workspaceId={STORY_WORKSPACE_ID}
							terminalId={ID}
							terminalInstanceId={ID}
							agent={AGENT}
							startedWith={null}
							worktreePath={STORY_WORKTREE}
							isActive
							isDropping={false}
							focusRef={focusRef}
							onField={fn()}
							onCardSlot={fn()}
							onPillSlot={fn()}
							onDraftSlot={fn()}
							onOpenFile={fn()}
						/>
					)}
				</div>
			</PaneMessageBox>
		</div>
	);
}

const meta = {
	component: ChatOnAnAwayMac,
	decorators: [
		(Story) => (
			<StoryWorkspaceTrpcProvider answers={STORY_HOST_FILES}>
				<Story />
			</StoryWorkspaceTrpcProvider>
		),
	],
} satisfies Meta<typeof ChatOnAnAwayMac>;

export default meta;
type Story = StoryObj<typeof meta>;

const field = (canvasElement: HTMLElement) =>
	waitFor(
		() => {
			const [found, ...others] = canvasElement.querySelectorAll<HTMLElement>(
				"form [contenteditable='true'], textarea:not(.xterm-helper-textarea)",
			);
			if (!found || others.length > 0) throw new Error("Not one message box");
			return found;
		},
		{ timeout: 5_000 },
	);

const saysItWaits = (input: HTMLElement) =>
	waitFor(() =>
		expect(
			input
				.querySelector("[data-placeholder]")
				?.getAttribute("data-placeholder"),
		).toContain(HOST),
	);

const waiting = () => useWaitingMessagesStore.getState().messages[ID];

const TEXT = "Now do the same for the fonts.";

export const TakesAMessageForLater: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const input = await field(canvasElement);
		await saysItWaits(input);
		await userEvent.click(input);
		await userEvent.keyboard(`${TEXT}{Enter}`);
		await canvas.findByText(`Sends when ${HOST} is back`);
		await expect(waiting()).toMatchObject({
			text: TEXT,
			status: "waiting",
			read: STOPPED_AT,
		});
		await expect(input).toHaveTextContent("");

		// The send's flying copies go once the bubble has landed.
		await waitFor(() => expect(canvas.getAllByText(TEXT)).toHaveLength(1), {
			timeout: 3_000,
		});
		await expect(canvas.queryByText("Sending")).not.toBeInTheDocument();
	},
};

/** One waits at a time, so the second stays in the box. */
export const TwoQuickMessages: Story = {
	play: async ({ canvasElement }) => {
		const input = await field(canvasElement);
		await saysItWaits(input);
		await userEvent.click(input);
		await userEvent.keyboard(`${TEXT}{Enter}Then the images.{Enter}`);
		await waitFor(() => expect(waiting()?.text).toBe(TEXT));
		await waitFor(() => expect(input).toHaveTextContent("Then the images."));
	},
};

/** The agent said something after the words on screen, so the user decides when it goes. */
export const NewerReplyUnread: Story = {
	args: { seenEventAt: STOPPED_AT - 1 },
	play: async ({ canvasElement }) => {
		const input = await field(canvasElement);
		await saysItWaits(input);
		await userEvent.click(input);
		await userEvent.keyboard(`${TEXT}{Enter}`);
		await within(canvasElement).findByText(/Won't send by itself/);
		await expect(waiting()?.read).toBeNull();
	},
};

export const ButtonsShowOnHover: Story = {
	args: { message: { text: TEXT, status: "waiting", read: STOPPED_AT } },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const discard = await canvas.findByRole("button", { name: "Discard" });
		const words = await canvas.findByText(TEXT);
		const actions = discard.closest("[data-queued-actions]");
		if (!actions) throw new Error("Not beside the message");
		await expect(getComputedStyle(actions).opacity).toBe("0");
		await expect(discard.getBoundingClientRect().right).toBeLessThanOrEqual(
			words.getBoundingClientRect().left,
		);
		await userEvent.click(discard);
		await waitFor(() =>
			expect(canvas.queryByText(TEXT)).not.toBeInTheDocument(),
		);
		await expect(waiting()).toBeUndefined();
	},
};

export const LongTextNarrow: Story = {
	args: {
		width: 340,
		message: {
			text: "Now do the same for the fonts, and tell me how long the build takes with both of them kept.",
			status: "waiting",
			read: STOPPED_AT,
		},
	},
	play: async ({ canvasElement }) => {
		const words = await within(canvasElement).findByText(/same for the fonts/);
		await expect(words.getBoundingClientRect().width).toBeGreaterThan(120);
	},
};

export const EditPutsItBackInTheBox: Story = {
	args: { message: { text: TEXT, status: "waiting", read: STOPPED_AT } },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("button", { name: "Edit" }));
		const input = await field(canvasElement);
		await waitFor(() => expect(input).toHaveTextContent(TEXT));
		await expect(waiting()).toBeUndefined();
		await expect(input).toHaveFocus();
	},
};

/** It went out as the user pressed Edit, so its words aren't in the box too. */
export const EditOneOnItsWay: Story = {
	args: {
		message: { text: TEXT, status: "waiting", read: STOPPED_AT },
		takeBack: fn(async () => null),
	},
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("button", { name: "Edit" }));
		await waitFor(() => expect(args.takeBack).toHaveBeenCalled());
		await expect(await field(canvasElement)).toHaveTextContent("");
	},
};

/** The words come back, before what the user has typed since. */
export const NotKept: Story = {
	args: {
		queue: async () => {
			await new Promise((resolve) => setTimeout(resolve, 150));
			throw new Error("main is gone");
		},
	},
	play: async ({ canvasElement }) => {
		const input = await field(canvasElement);
		await saysItWaits(input);
		await userEvent.click(input);
		await userEvent.keyboard(`${TEXT}{Enter}`);
		await waitFor(() => expect(input).toHaveTextContent(""));
		await userEvent.keyboard("Then");
		await waitFor(() =>
			expect(draftOf(ID).textStore.get()).toBe(`${TEXT}\nThen`),
		);
		await expect(waiting()).toBeUndefined();
	},
};

/** The bubble the user sent is the one that waits, and the one that goes out. */
export const StaysOneBubbleAsItGoes: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const input = await field(canvasElement);
		await saysItWaits(input);
		await userEvent.click(input);
		await userEvent.keyboard(`${TEXT}{Enter}`);
		await canvas.findByText(`Sends when ${HOST} is back`);
		const bubble = await canvas.findByText(TEXT);
		const message = waiting();
		if (!message) throw new Error("Nothing waits");
		useWaitingMessagesStore.setState({
			messages: { [ID]: { ...message, status: "sending" } },
		});
		await canvas.findByText("Sending…");
		useWaitingMessagesStore.setState({ messages: {} });
		await waitFor(() =>
			expect(canvas.queryByText("Sending…")).not.toBeInTheDocument(),
		);
		await expect(canvas.getAllByText(TEXT)).toEqual([bubble]);
	},
};

/** One that may have arrived goes again only when the user sends it himself. */
export const NotSentAfterAll: Story = {
	args: {
		message: { text: TEXT, status: "held", read: STOPPED_AT, why: "in-doubt" },
	},
	play: async ({ canvasElement }) => {
		const input = await field(canvasElement);
		await userEvent.click(input);
		await userEvent.keyboard("Then the images.{Enter}");
		await waitFor(() => expect(input).toHaveTextContent("Then the images."));
		await expect(waiting()).toMatchObject({ text: TEXT, status: "held" });

		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Send" }),
		);
		await waitFor(() =>
			expect(waiting()).toMatchObject({ text: TEXT, status: "waiting" }),
		);
	},
};

/** A long reason and its buttons, in the narrowest pane. */
export const HeldInANarrowPane: Story = {
	args: {
		width: 340,
		message: { text: TEXT, status: "held", read: STOPPED_AT, why: "in-doubt" },
	},
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText(/May not have arrived/);
		await expect(
			within(canvasElement).queryByText("Sending"),
		).not.toBeInTheDocument();
	},
};

/** The terminal under the chat can still have the keyboard as its Mac goes. */
export const TerminalKeysGoToTheBox: Story = {
	play: async ({ canvasElement }) => {
		const input = await field(canvasElement);
		await saysItWaits(input);
		input.blur();
		const terminal = canvasElement.querySelector(".xterm-helper-textarea");
		if (!terminal) throw new Error("No terminal");
		fireEvent.keyDown(terminal, { key: "a" });
		await waitFor(() => expect(input).toHaveFocus());
	},
};

export const Narrow: Story = {
	args: {
		width: 340,
		message: { text: TEXT, status: "waiting", read: STOPPED_AT },
	},
};
