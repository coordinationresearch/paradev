import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	type ComponentProps,
	type CSSProperties,
	useRef,
	useState,
} from "react";
import { StoryElectronTrpcProvider } from "renderer/lib/storybook/StoryElectronTrpcProvider";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import {
	STORY_HOST_FILES,
	StoryWorkspaceTrpcProvider,
} from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/fixtureProviders";
import {
	ChatScript,
	outboxEntry,
	STORY_WORKSPACE_ID,
	STORY_WORKTREE,
} from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/fixtures";
import { useFleetActionsStore } from "../../../../utils/fleetActions";
import {
	FLEET_CHAT_WIDTH_CLASSNAME,
	FLEET_GLASS_CLASSNAME,
} from "../../../FleetChatBox";
import { FleetSuggestionStrip } from "../../../FleetSuggestionStrip";
import { UnsentAnswer } from "../UnsentAnswer";
import { FleetChatBody } from "./FleetChatBody";

type BodyProps = ComponentProps<typeof FleetChatBody>;

const WORDS = "Why does the build take four minutes?";
const LATER = "Do the same for the fonts.";
const ANSWER =
	"The icon step has no cache. It takes three of the four minutes.";

function longChat() {
	const chat = new ChatScript();
	chat.turn();
	chat.user(WORDS);
	chat.agent(`${ANSWER} It draws every icon again on each build.`);
	chat.turn();
	chat.user("Add one, keyed on the files the icons are drawn from.");
	chat.agent(
		"Added. The icon step now reads its cache first, and a build with nothing changed skips it.\n\nI kept the old command as `bun run icons --fresh`, for when a cache looks wrong.",
	);
	chat.turn();
	chat.user("How long is a build now?");
	chat.agent(
		"**50 seconds** with a warm cache, down from 4 minutes. The first build after a new icon takes 58.",
	);
	return chat;
}

function firstTurn() {
	const chat = new ChatScript();
	chat.turn("running");
	chat.user(WORDS, [], { clientId: "sent" });
	chat.agent(ANSWER);
	return chat;
}

/** The body in its pane, over the room the message box takes. Next goes to the state after this one. */
function Pane({
	steps = [],
	...first
}: BodyProps & { steps?: Partial<BodyProps>[] }) {
	const [step, setStep] = useState(0);
	const shown: BodyProps = Object.assign({}, first, ...steps.slice(0, step));
	return (
		<>
			<div
				className="relative flex h-[560px] w-[720px] max-w-full flex-col overflow-hidden bg-background text-sm"
				style={{ "--chat-box": "72px" } as CSSProperties}
			>
				<FleetChatBody {...shown} />
				<div className="absolute inset-x-3 bottom-8">
					<div
						className={`mx-auto h-10 max-w-[680px] rounded-[20px] ${FLEET_GLASS_CLASSNAME}`}
					/>
				</div>
			</div>
			{steps.length > 0 && (
				<button type="button" onClick={() => setStep(step + 1)}>
					Next
				</button>
			)}
		</>
	);
}

const meta = {
	component: Pane,
	args: {
		terminalId: "story",
		file: undefined,
		snapshot: null,
		outbox: [],
		read: "loading",
		isWorking: false,
		hasOlder: false,
		onLoadOlder: async () => false,
		isActive: true,
		onCloseFind: fn(),
		onShowTerminal: fn(),
		workspaceId: STORY_WORKSPACE_ID,
		worktreePath: STORY_WORKTREE,
		onOpenFile: fn(),
	},
	decorators: [
		(Story) => (
			<StoryWorkspaceTrpcProvider answers={STORY_HOST_FILES}>
				<Story />
			</StoryWorkspaceTrpcProvider>
		),
	],
} satisfies Meta<typeof Pane>;

export default meta;
type Story = StoryObj<typeof meta>;

const next = (canvasElement: HTMLElement) =>
	userEvent.click(within(canvasElement).getByRole("button", { name: "Next" }));

export const Loading: Story = {
	play: async ({ canvasElement }) => {
		await expect(
			await within(canvasElement).findByRole("status"),
		).toHaveTextContent("Loading chat");
	},
};

/** The chat the user waited for takes the place of its shape, from the newest message up. */
export const Arrives: Story = {
	args: {
		steps: [{ file: "one", read: "ready", snapshot: longChat().snapshot() }],
	},
	play: async ({ canvasElement }) => {
		const pane = within(canvasElement);
		await pane.findByRole("status");
		await next(canvasElement);
		const answer = await pane.findByText(/with a warm cache/);
		const row = answer.closest<HTMLElement>("[data-message-id]");
		if (!row) throw new Error("No row");
		const [arrival] = row.getAnimations();
		if (!arrival) throw new Error("The row doesn't come in");
		const opacityAt = (ms: number) => {
			arrival.currentTime = ms;
			return Number(getComputedStyle(row).opacity);
		};
		arrival.pause();
		expect(opacityAt(0)).toBe(0);
		expect(opacityAt(260)).toBeGreaterThan(0.5);
		arrival.finish();
		expect(getComputedStyle(row).opacity).toBe("1");
		await waitFor(() => expect(pane.queryByRole("status")).toBeNull());
		expect(answer).toBeVisible();
	},
};

export const NoMessages: Story = {
	args: { read: "empty" },
	play: async ({ canvasElement }) => {
		const pane = within(canvasElement);
		await pane.findByText("No messages yet");
		expect(pane.queryByRole("button")).toBeNull();
	},
};

/** A working agent has a conversation, even before its file is found. */
export const WorkingWithNoFile: Story = {
	args: { read: "empty", isWorking: true },
	play: async ({ canvasElement }) => {
		const pane = within(canvasElement);
		await expect(await pane.findByRole("status")).toHaveTextContent(
			"Loading chat",
		);
		expect(pane.queryByText("No messages yet")).toBeNull();
	},
};

export const CouldNotRead: Story = {
	args: { read: "failed" },
	play: async ({ canvasElement, args }) => {
		await userEvent.click(
			await within(canvasElement).findByRole("button", {
				name: "Open Terminal",
			}),
		);
		expect(args.onShowTerminal).toHaveBeenCalledOnce();
	},
};

export const OldMac: Story = { args: { read: "too-old" } };

/** A message sent while the chat is still read shows at once, through a failed read, and at the end of the chat when it comes. */
export const SentWhileLoading: Story = {
	args: {
		steps: [
			{ outbox: [outboxEntry(LATER, "queued", "sent")] },
			{ read: "failed" },
			{ file: "one", read: "ready", snapshot: longChat().snapshot() },
		],
	},
	play: async ({ canvasElement }) => {
		const pane = within(canvasElement);
		await pane.findByRole("status");
		await next(canvasElement);
		const words = await pane.findByText(LATER);
		await waitFor(() => expect(pane.queryByRole("status")).toBeNull());
		await next(canvasElement);
		expect(words.isConnected).toBe(true);
		await next(canvasElement);
		await pane.findByText(/with a warm cache/);
		expect(words.isConnected).toBe(true);
		const box = canvasElement
			.querySelector("[data-chat-viewport]")
			?.getBoundingClientRect();
		await waitFor(() =>
			expect(words.getBoundingClientRect().bottom).toBeLessThan(
				box?.bottom ?? 0,
			),
		);
	},
};

/** The first message shows at once, and stays the same bubble when the agent's file comes. */
export const FirstMessage: Story = {
	args: {
		read: "empty",
		steps: [
			{ outbox: [outboxEntry(WORDS, "queued", "sent")] },
			{
				file: "one",
				read: "ready",
				isWorking: true,
				outbox: [],
				snapshot: firstTurn().snapshot(),
			},
		],
	},
	play: async ({ canvasElement }) => {
		const pane = within(canvasElement);
		await pane.findByText("No messages yet");
		await next(canvasElement);
		const words = await pane.findByText(WORDS);
		await waitFor(() => expect(pane.queryByText("No messages yet")).toBeNull());
		await next(canvasElement);
		await pane.findByText(ANSWER);
		expect(words.isConnected).toBe(true);
	},
};

const onRemove = fn();
const UNSENT = "Do both in one go, about a minute.";
const unsent = (why: string | null, uncertain = false, text = UNSENT) => (
	<UnsentAnswer
		miss={{
			ask: {
				key: "question",
				hostId: "studio",
				workspace: "icons",
				terminal: "story",
				id: "question",
				hash: "a1",
				ask: "Turn both on now, or one at a time?",
				recommendation: UNSENT,
			},
			pick: { n: 0, set: null, text, edited: false },
			why,
			uncertain,
		}}
		agentName="Claude"
		onRemove={onRemove}
	/>
);
const chatWith = (end: BodyProps["end"]) => ({
	file: "one",
	read: "ready" as const,
	snapshot: longChat().snapshot(),
	end,
});

/** An answer that came too late is the last message, over the message box and not under it. */
export const AnswerNotSent: Story = {
	args: chatWith(unsent("The screen changed")),
	play: async ({ canvasElement }) => {
		const pane = within(canvasElement);
		const words = await pane.findByText(UNSENT);
		await expect(
			await pane.findByText(/Claude had moved on/),
		).toHaveTextContent("Not sent. Claude had moved on.");
		const box = canvasElement.querySelector(".absolute.inset-x-3.bottom-8");
		await waitFor(() =>
			expect(
				pane.getByRole("button", { name: "Remove" }).getBoundingClientRect()
					.bottom,
			).toBeLessThanOrEqual(box?.getBoundingClientRect().top ?? 0),
		);
		expect(words).toBeVisible();
		await userEvent.click(pane.getByRole("button", { name: "Remove" }));
		expect(onRemove).toHaveBeenCalled();
	},
};

export const AnswerMaybeSent: Story = {
	args: chatWith(
		unsent(
			null,
			true,
			"Do both in one go. Start with the phone, wait until it says that it is paired, and then turn the approvals on for the two Studios and for the laptop.",
		),
	),
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText(/Look in the terminal/);
	},
};

function OverOpenPill() {
	const surface = useRef<HTMLDivElement>(null);
	const [pillSlot, setPillSlot] = useState<HTMLElement | null>(null);
	const field = useRef<HTMLTextAreaElement>(null);
	return (
		<StoryElectronTrpcProvider answers={{}}>
			<div className="chat-over-strip relative flex h-[560px] w-[1100px] max-w-full flex-col overflow-hidden bg-background text-sm">
				<div
					className="relative flex min-h-0 flex-1 flex-col"
					style={
						{
							"--chat-box": "calc(92px + var(--strip-glide))",
						} as CSSProperties
					}
				>
					<FleetChatBody
						{...meta.args}
						{...chatWith(unsent("The screen changed"))}
					/>
					<div className="absolute inset-x-3 bottom-(--strip-glide)">
						<div
							ref={setPillSlot}
							className={`relative mb-2 flex ${FLEET_CHAT_WIDTH_CLASSNAME}`}
						/>
						<div
							data-testid="box"
							className={`h-11 rounded-[20px] ${FLEET_CHAT_WIDTH_CLASSNAME} ${FLEET_GLASS_CLASSNAME}`}
						/>
					</div>
				</div>
				<div ref={surface} />
				<FleetSuggestionStrip
					hostId="studio"
					workspaceId="icons"
					terminalId="story"
					terminal={null}
					surfaceRef={surface}
					fieldRef={field}
					typeAnswer={async () => null}
					isCovered
					pillSlot={pillSlot}
				/>
			</div>
		</StoryElectronTrpcProvider>
	);
}

/** The pill is over the message box, and covers nothing. */
export const AnswerNotSentOverOpenPill: Story = {
	beforeEach: () => {
		useFleetActionsStore.setState(useFleetActionsStore.getInitialState(), true);
	},
	render: () => <OverOpenPill />,
	play: async ({ canvasElement }) => {
		const pane = within(canvasElement);
		await pane.findByText(UNSENT);
		useFleetActionsStore.getState().setActions([
			{
				hostId: "studio",
				workspaceId: "icons",
				id: "7",
				label: "Compare the two icons side by side",
				terminal: "story",
			},
		]);
		const open = await pane.findByText("Compare the two icons side by side");
		const box = pane.getByTestId("box");
		await waitFor(() => {
			const pill = open.closest("button")?.getBoundingClientRect();
			const { left, top } = box.getBoundingClientRect();
			expect(pill?.left).toBe(left);
			expect(pill?.bottom).toBeLessThanOrEqual(top);
		});
	},
};
