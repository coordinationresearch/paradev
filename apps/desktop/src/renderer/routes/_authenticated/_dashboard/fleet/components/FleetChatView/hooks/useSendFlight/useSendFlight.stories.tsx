import type { Meta, StoryObj } from "@storybook/react-vite";
import type { OutboxEntry } from "@superset/chat/core";
import {
	PromptInput,
	PromptInputProvider,
	usePromptInputController,
} from "@superset/ui/ai-elements/prompt-input";
import { cn } from "@superset/ui/utils";
import { ArrowUpIcon } from "lucide-react";
import { type CSSProperties, useMemo, useRef, useState } from "react";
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
} from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/fixtureProviders";
import {
	ChatScript,
	STORY_WORKSPACE_ID,
	STORY_WORKTREE,
} from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/fixtures";
import { TiptapPromptEditor } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/components/TerminalRichInput/components/TiptapPromptEditor";
import { shownChat, withAttachmentTags } from "../../../../utils/shownChat";
import {
	FLEET_CHAT_EDITOR_CLASSNAME,
	FLEET_CHAT_FORM_CLASSNAME,
	FLEET_SEND_CLASSNAME,
	FleetChatBox,
	FleetChatRow,
	FleetSendSlot,
	RESTING_HEIGHT,
} from "../../../FleetChatBox";
import { FleetChatBody } from "../../components/FleetChatBody";
import { useSendFlight } from "./useSendFlight";

const SCREENSHOT = ".paradev/attachments/Screenshot_2026-12-29.png";

function screenshotPng(): string {
	const canvas = document.createElement("canvas");
	canvas.width = 640;
	canvas.height = 400;
	const context = canvas.getContext("2d");
	if (!context) return "";
	context.fillStyle = "#3b5bdb";
	context.fillRect(0, 0, 640, 400);
	context.fillStyle = "#ffffff";
	context.fillRect(40, 40, 240, 32);
	context.fillRect(40, 96, 560, 264);
	return canvas.toDataURL("image/png").split(",")[1] ?? "";
}

function chatSoFar(moreTurns: number) {
	const chat = new ChatScript();
	chat.turn();
	chat.user("Why does the build take four minutes?");
	chat.agent(
		"The icon step has no cache. It takes **three** of the four minutes, and it draws every icon again on each build.",
	);
	chat.turn();
	chat.user(`Can it look like this? ${SCREENSHOT}`);
	chat.agent("Yes. The icons keep their size, and the row is 4 px shorter.");
	for (let turn = 0; turn < moreTurns; turn++) {
		chat.turn();
		chat.user("How long is a build now?");
		chat.agent("50 seconds with a warm cache.");
	}
	return chat;
}

function Chat({
	attached,
	writesAfterMs,
	refusesAfterMs,
	isNew = false,
	moreTurns = 0,
}: {
	attached?: string;
	writesAfterMs?: number;
	refusesAfterMs?: number;
	isNew?: boolean;
	moreTurns?: number;
}) {
	const { textInput } = usePromptInputController();
	const rootRef = useRef<HTMLDivElement | null>(null);
	const skyRef = useRef<HTMLDivElement | null>(null);
	const [outbox, setOutbox] = useState<OutboxEntry[]>([]);
	const [chat] = useState(() =>
		isNew ? new ChatScript() : chatSoFar(moreTurns),
	);
	const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
	const isWritten = !isNew || names.size > 0;
	const [boxHeight, setBoxHeight] = useState(RESTING_HEIGHT);
	const [isAtEnd, setIsAtEnd] = useState(true);
	const snapshot = useMemo(
		() => shownChat(chat.snapshot(), names),
		[chat, names],
	);
	const { press, leave } = useSendFlight(
		rootRef,
		skyRef,
		outbox.map(({ clientId }) => clientId),
	);
	const send = (typed: string) => {
		const id = `sent-${names.size}`;
		const text = attached ? `${typed} ${attached}` : typed;
		leave(id);
		setBoxHeight(RESTING_HEIGHT);
		setOutbox([
			{
				commandId: id,
				clientId: id,
				content: [{ type: "text", text: withAttachmentTags(text) }],
				state: "queued",
				attempts: 0,
				lastError: null,
			},
		]);
		if (refusesAfterMs !== undefined)
			setTimeout(() => {
				setOutbox([]);
				textInput.setInput(typed);
			}, refusesAfterMs);
		if (writesAfterMs !== undefined)
			setTimeout(() => {
				chat.turn("running");
				const written = chat.user(text, [], { clientId: undefined });
				chat.agent("On it.");
				setOutbox([]);
				setNames((before) => new Map(before).set(written.id, id));
			}, writesAfterMs);
	};
	return (
		<div
			ref={rootRef}
			data-theme-surface="chat"
			className="relative flex h-[560px] w-[640px] flex-col overflow-hidden bg-background text-sm"
			style={
				{
					"--chat-room": "300px",
					"--chat-box": `${boxHeight + 8}px`,
					"--strip-glide": "8px",
				} as CSSProperties
			}
			onSubmitCapture={press}
		>
			<FleetChatBody
				terminalId="story"
				file={isWritten ? "one" : undefined}
				snapshot={isWritten ? snapshot : null}
				outbox={outbox}
				read={isWritten ? "ready" : "empty"}
				isWorking={false}
				hasOlder={false}
				onLoadOlder={async () => false}
				isActive
				onCloseFind={fn()}
				onShowTerminal={fn()}
				workspaceId={STORY_WORKSPACE_ID}
				worktreePath={STORY_WORKTREE}
				onOpenFile={fn()}
				onAtEnd={setIsAtEnd}
			/>
			<div className="absolute inset-x-3 bottom-(--strip-glide)">
				<FleetChatBox
					text={textInput.value}
					mark={
						<span className="size-9 shrink-0 rounded-full bg-foreground/30" />
					}
					placeholder="Reply"
					staysOpen={false}
					isAtEnd={isAtEnd}
					onFocusInput={textInput.focus}
					onOpenHeight={setBoxHeight}
				>
					<PromptInput
						onSubmit={({ text }) => send(text)}
						className={FLEET_CHAT_FORM_CLASSNAME}
					>
						<FleetChatRow
							send={
								<FleetSendSlot isOpen={textInput.value.trim() !== ""}>
									<button
										type="submit"
										className={cn(
											FLEET_SEND_CLASSNAME,
											"flex items-center justify-center",
										)}
										aria-label="Send"
									>
										<ArrowUpIcon className="size-3.5" strokeWidth={2.5} />
									</button>
								</FleetSendSlot>
							}
						>
							<TiptapPromptEditor
								cwd="/work/app"
								searchFiles={async () => []}
								slashCommands={[]}
								className={FLEET_CHAT_EDITOR_CLASSNAME}
								placeholder="Reply"
							/>
						</FleetChatRow>
					</PromptInput>
				</FleetChatBox>
			</div>
			<div
				ref={skyRef}
				data-sky=""
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 overflow-hidden"
			/>
		</div>
	);
}

const meta = {
	component: Chat,
	decorators: [
		(Story) => (
			<StoryWorkspaceTrpcProvider
				answers={{
					...STORY_HOST_FILES,
					"filesystem.readFile": () => ({
						kind: "bytes",
						content: screenshotPng(),
						byteLength: 2048,
						exceededLimit: false,
						revision: "story",
					}),
				}}
			>
				<PromptInputProvider>
					<Story />
				</PromptInputProvider>
			</StoryWorkspaceTrpcProvider>
		),
	],
} satisfies Meta<typeof Chat>;

export default meta;
type Story = StoryObj<typeof meta>;

const boxOf = (canvasElement: HTMLElement) =>
	waitFor(() => {
		const found = canvasElement.querySelector<HTMLElement>(
			"[contenteditable='true']",
		);
		if (!found) throw new Error("The box isn't ready");
		return found;
	});

async function type(canvasElement: HTMLElement, text: string) {
	const editor = await boxOf(canvasElement);
	await userEvent.click(editor);
	await userEvent.type(editor, text);
	await waitFor(() => expect(editor).toHaveTextContent(text));
	await userEvent.click(
		within(canvasElement).getByRole("button", { name: "Send" }),
	);
}

function sentBubble(canvasElement: HTMLElement) {
	const bubble = canvasElement.querySelector(
		"[data-find-item='sent-0']",
	)?.parentElement;
	if (!bubble) throw new Error("No bubble");
	return bubble;
}

const inFlight = (canvasElement: HTMLElement) =>
	canvasElement.querySelector("[data-sky]")?.childElementCount ?? 0;

/** The words leave the box as the bubble, which then stays the same one when the agent's file has it. */
export const Send: Story = {
	args: { writesAfterMs: 900 },
	play: async ({ canvasElement }) => {
		await type(canvasElement, "Then add a cache.");
		await waitFor(() => expect(inFlight(canvasElement)).toBe(1));
		const bubble = sentBubble(canvasElement);
		expect(bubble.style.opacity).toBe("0");
		await waitFor(() => expect(inFlight(canvasElement)).toBe(0));
		expect(bubble).toBeVisible();
		expect(bubble.style.opacity).toBe("");
		await within(canvasElement).findByText("On it.");
		expect(bubble.isConnected).toBe(true);
	},
};

/** The first message of a new chat flies too, and stays the same bubble once the agent's file has it. */
export const FirstMessage: Story = {
	args: { isNew: true, writesAfterMs: 900 },
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText("No messages yet");
		await type(canvasElement, "Why is the build slow?");
		await waitFor(() => expect(inFlight(canvasElement)).toBe(1));
		const bubble = sentBubble(canvasElement);
		await waitFor(() => expect(inFlight(canvasElement)).toBe(0));
		await within(canvasElement).findByText("On it.");
		expect(bubble.isConnected).toBe(true);
	},
};

export const LongMessage: Story = {
	play: async ({ canvasElement }) => {
		await type(
			canvasElement,
			"Then add a cache for the icons, keyed on the files they are drawn from, and measure the build again with a cold cache and a warm one so we know what it saves.",
		);
		await waitFor(() => expect(inFlight(canvasElement)).toBe(1));
		await waitFor(() => expect(inFlight(canvasElement)).toBe(0));
		expect(sentBubble(canvasElement)).toBeVisible();
	},
};

export const WithPicture: Story = {
	args: { attached: SCREENSHOT },
	play: async ({ canvasElement }) => {
		await type(canvasElement, "Match this one.");
		await waitFor(() => expect(inFlight(canvasElement)).toBe(0));
		expect(sentBubble(canvasElement)).toHaveTextContent(/^Match this one\.$/);
	},
};

/** A message the terminal refuses goes back in the box. */
export const Refused: Story = {
	args: { refusesAfterMs: 250 },
	play: async ({ canvasElement }) => {
		await type(canvasElement, "Then add a cache.");
		await waitFor(() => expect(inFlight(canvasElement)).toBe(1));
		await waitFor(() => expect(inFlight(canvasElement)).toBe(0));
		expect(
			canvasElement.querySelector("[contenteditable='true']"),
		).toHaveTextContent("Then add a cache.");
		expect(canvasElement.querySelector("[data-find-item='sent-0']")).toBeNull();
	},
};

/** A long message folds to one line only on a click in the chat while the user reads back. */
export const BoxFoldsOnlyOnAClickWhileHeReadsBack: Story = {
	args: { moreTurns: 8 },
	play: async ({ canvasElement }) => {
		const input = await boxOf(canvasElement);
		await userEvent.click(input);
		await userEvent.keyboard("Run the suite{Shift>}{Enter}{/Shift}twice");
		const resting = () => canvasElement.querySelector("[data-resting]");
		const viewport = canvasElement.querySelector<HTMLElement>(
			"[data-chat-viewport]",
		);
		if (!viewport) throw new Error("No chat");
		const toEnd = () =>
			canvasElement.querySelector(
				'[aria-label="Scroll to bottom"][data-active="true"]',
			);
		const readBack = async () => {
			await fireEvent.wheel(viewport, { deltaY: -200 });
			viewport.scrollTop = 0;
			await waitFor(() => expect(toEnd()).toBeInTheDocument());
		};
		await fireEvent.pointerDown(viewport);
		await expect(resting()).toBeNull();
		await readBack();
		input.blur();
		await expect(resting()).toBeNull();
		await fireEvent.pointerDown(viewport);
		await waitFor(() => expect(resting()).toHaveTextContent("Run the suite"));
		await userEvent.click(toEnd() as Element);
		await waitFor(() => expect(resting()).toBeNull());
		await readBack();
		await fireEvent.pointerDown(toEnd() as Element);
		await expect(resting()).toBeNull();
		await fireEvent.pointerDown(viewport);
		await waitFor(() => expect(resting()).not.toBeNull());
		input.focus();
		await expect(resting()).not.toBeNull();
		input.blur();
		await fireEvent.pointerUp(viewport);
		for (let frame = 0; frame < 3; frame++)
			await new Promise((drawn) => requestAnimationFrame(drawn));
		input.focus();
		await waitFor(() => expect(resting()).toBeNull());
		await fireEvent.pointerDown(viewport);
		await waitFor(() => expect(resting()).not.toBeNull());
		await userEvent.click(input);
		await expect(resting()).toBeNull();
	},
};
