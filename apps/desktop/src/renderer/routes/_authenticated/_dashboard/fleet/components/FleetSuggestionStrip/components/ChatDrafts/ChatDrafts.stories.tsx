import type { Meta, StoryObj } from "@storybook/react-vite";
import type { OutboxEntry } from "@superset/chat/core";
import {
	PromptInput,
	PromptInputProvider,
	usePromptInputController,
} from "@superset/ui/ai-elements/prompt-input";
import { cn } from "@superset/ui/utils";
import type { FleetAsk } from "main/lib/fleet-asks";
import {
	type CSSProperties,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { StoryElectronTrpcProvider } from "renderer/lib/storybook/StoryElectronTrpcProvider";
import { expect, fn, userEvent, waitFor } from "storybook/test";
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
import { draftOf } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/components/TerminalRichInput/terminalDrafts";
import { useChatDrops } from "../../../../hooks/useChatDrops";
import { useFleetAsksStore } from "../../../../utils/fleetAsks";
import { shownContent } from "../../../../utils/shownChat";
import {
	FLEET_CHAT_EDITOR_CLASSNAME,
	FLEET_CHAT_FORM_CLASSNAME,
	FLEET_CHAT_WIDTH_CLASSNAME,
	FleetChatBox,
	FleetChatRow,
	FleetSendSlot,
	RESTING_HEIGHT,
} from "../../../FleetChatBox";
import { FleetChatBody } from "../../../FleetChatView/components/FleetChatBody";
import { DRAFT_SLOT } from "../../../FleetChatView/hooks/useThreadSlide";
import { FleetSuggestionStrip } from "../../FleetSuggestionStrip";

const TERMINAL = "story-drafts";
const RECOMMENDED =
	"Yes, ship the blue icon and keep the red one for the beta.";
const question = (suggestions = true): FleetAsk => ({
	hostId: "studio",
	workspace: "icons",
	terminal: TERMINAL,
	id: "question-1",
	hash: "a1",
	ask: "Should I ship the blue one?",
	recommendation: RECOMMENDED,
	...(suggestions && {
		suggestions: {
			set: "s1",
			items: [
				{ n: 1, text: "No, wait for the red one", sends: true },
				{
					n: 2,
					text: "Ship both, then show me how each one looks in the menu bar in light and dark mode before the beta goes out to anyone",
					sends: true,
				},
				{ n: 3, text: "Tell the design channel first", sends: false },
			],
		},
	}),
});

const LONG =
	"Then draw the red one again at every size the menu bar and the Dock use, and tell me which of its lines fill in at the smallest one.";

function chatSoFar() {
	const chat = new ChatScript();
	chat.turn();
	chat.user(LONG);
	chat.agent("Drawn again.");
	chat.turn();
	chat.user("Draw the icon in blue and in red.");
	chat.agent(
		"Both icons are drawn, at every size the menu bar and the Dock use.",
	);
	chat.turn();
	chat.user("Which one reads better in the menu bar?");
	chat.agent(
		"The blue one. At 16 px the red one fills in, so its two halves look like one shape.\n\nBoth icons are ready. Should I ship the blue one?",
	);
	return chat.snapshot();
}

/** The chat, its message box and the strip, as a terminal's pane has them. */
function Pane({ width = 720 }: { width?: number }) {
	const { textInput, attachments } = usePromptInputController();
	const { isDropping, chatDrops } = useChatDrops();
	const placeholder = isDropping ? "Drop to attach" : "Reply";
	const surface = useRef<HTMLDivElement>(null);
	const field = useRef<HTMLTextAreaElement>(null);
	const [chatField, setChatField] = useState<HTMLElement | null>(null);
	const [draftSlot, setDraftSlot] = useState<HTMLElement | null>(null);
	const [boxHeight, setBoxHeight] = useState(RESTING_HEIGHT);
	const [snapshot] = useState(chatSoFar);
	const text = textInput.value;
	useEffect(() => draftOf(TERMINAL).textStore.set(text), [text]);
	const landed = useFleetAsksStore((state) => state.landed.get(TERMINAL));
	const outbox = useMemo<OutboxEntry[]>(
		() =>
			landed
				? [
						{
							commandId: landed.id,
							clientId: landed.id,
							content: shownContent(landed.text),
							state: "queued",
							attempts: 0,
							lastError: null,
						},
					]
				: [],
		[landed],
	);
	return (
		<div data-files={attachments.files.length} {...chatDrops}>
			<div
				data-theme-surface="chat"
				className="chat-over-strip relative flex h-[560px] max-w-full flex-col overflow-hidden bg-background text-sm"
				style={{ width }}
			>
				<div
					className="relative flex min-h-0 flex-1 flex-col"
					style={
						{
							"--chat-room": "300px",
							"--chat-box": `calc(${boxHeight}px + var(--strip-glide))`,
						} as CSSProperties
					}
				>
					<FleetChatBody
						terminalId={TERMINAL}
						file="one"
						snapshot={snapshot}
						outbox={outbox}
						end={<div ref={setDraftSlot} {...{ [DRAFT_SLOT]: "" }} />}
						read="ready"
						isWorking={false}
						hasOlder={false}
						onLoadOlder={async () => false}
						isActive
						onCloseFind={fn()}
						onShowTerminal={fn()}
						workspaceId={STORY_WORKSPACE_ID}
						worktreePath={STORY_WORKTREE}
						onOpenFile={fn()}
					/>
					<div
						ref={setChatField}
						className={cn(
							"absolute inset-x-3 bottom-(--strip-glide)",
							FLEET_CHAT_WIDTH_CLASSNAME,
						)}
					>
						<FleetChatBox
							text={text}
							mark={
								<span className="size-9 shrink-0 rounded-full bg-foreground/30" />
							}
							placeholder={placeholder}
							staysOpen={false}
							isAtEnd
							isDropping={isDropping}
							onFocusInput={textInput.focus}
							onOpenHeight={setBoxHeight}
						>
							<PromptInput
								onSubmit={() => {}}
								className={FLEET_CHAT_FORM_CLASSNAME}
							>
								<FleetChatRow
									send={<FleetSendSlot isOpen={false}>{null}</FleetSendSlot>}
								>
									<TiptapPromptEditor
										cwd="/work/app"
										searchFiles={async () => []}
										slashCommands={[]}
										className={FLEET_CHAT_EDITOR_CLASSNAME}
										placeholder={placeholder}
									/>
								</FleetChatRow>
							</PromptInput>
						</FleetChatBox>
					</div>
				</div>
			</div>
			<div ref={surface} />
			<FleetSuggestionStrip
				hostId="studio"
				workspaceId="icons"
				terminalId={TERMINAL}
				terminal={null}
				surfaceRef={surface}
				fieldRef={field}
				typeAnswer={typeAnswer}
				isCovered
				chatField={chatField}
				draftSlot={draftSlot}
			/>
		</div>
	);
}

const typeAnswer = fn();
const SENT = { op: "answer", sent: true, why: null, uncertain: false };

const meta = {
	component: Pane,
	beforeEach: () => {
		typeAnswer.mockReset();
		typeAnswer.mockImplementation(async (_ask, { text }) => ({
			isSent: true,
			typed: {
				text: `${text} (Your recommendation, sent via ParaFleet Driver.)`,
				after: 1,
			},
		}));
		draftOf(TERMINAL).textStore.set("");
		useFleetAsksStore.setState(useFleetAsksStore.getInitialState(), true);
	},
	decorators: [
		(Story) => (
			<StoryElectronTrpcProvider
				answers={{ "window.askFleetLaunch": () => SENT }}
			>
				<StoryWorkspaceTrpcProvider answers={STORY_HOST_FILES}>
					<PromptInputProvider>
						<Story />
					</PromptInputProvider>
				</StoryWorkspaceTrpcProvider>
			</StoryElectronTrpcProvider>
		),
	],
} satisfies Meta<typeof Pane>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The Drafts, with the keyboard in the message box. */
async function asked(canvasElement: HTMLElement, ask = question()) {
	const box = await waitFor(() => {
		const found = canvasElement.querySelector<HTMLElement>(
			"[contenteditable='true']",
		);
		if (!found) throw new Error("The box isn't ready");
		return found;
	});
	await userEvent.click(box);
	useFleetAsksStore.getState().setAsks([ask]);
	const drafts = () => [
		...canvasElement.querySelectorAll<HTMLElement>("[data-fleet-draft]"),
	];
	await waitFor(() => expect(drafts().length).toBeGreaterThan(0));
	await waitFor(() =>
		expect(canvasElement.querySelector("[data-fleet-drafts]")).toHaveAttribute(
			"data-fleet-drafts",
			"focused",
		),
	);
	return { box, drafts };
}
/** Longer than a Return waits for an answer to have been read. */
const read = () => new Promise((resolve) => setTimeout(resolve, 600));
const boxTop = (canvasElement: HTMLElement) =>
	canvasElement.querySelector("[data-chat-box]")?.getBoundingClientRect().top;

/** Every answer is over the message box, in full. */
export const Four: Story = {
	play: async ({ canvasElement }) => {
		const { drafts } = await asked(canvasElement);
		await expect(drafts()).toHaveLength(4);
		await waitFor(() =>
			expect(drafts().at(-1)?.getBoundingClientRect().bottom).toBeLessThan(
				boxTop(canvasElement) ?? 0,
			),
		);
	},
};

export const One: Story = {
	play: async ({ canvasElement }) => {
		const { drafts } = await asked(canvasElement, question(false));
		await expect(drafts()).toHaveLength(1);
	},
};

/** A question that finds words in the box shows nothing until the user erases them. */
export const AskedWhileHeWrites: Story = {
	play: async ({ canvasElement }) => {
		const { box, drafts } = await asked(canvasElement, question(false));
		const words = "Would it look the same in the next 30 days?";
		await userEvent.type(box, words);
		useFleetAsksStore
			.getState()
			.setAsks([{ ...question(), id: "question-2", ask: "And the red one?" }]);
		await read();
		await expect(box).toHaveTextContent(words);
		await expect(drafts()).toHaveLength(0);
		await expect(
			canvasElement.querySelector("[data-fleet-suggestion]"),
		).toBeNull();
	},
};

export const Narrow: Story = {
	args: { width: 380 },
	play: async ({ canvasElement }) => {
		await asked(canvasElement);
	},
};

/** The box is as wide as the user's widest message, and centered together with the agent's circle. */
export const AsWideAsAMessage: Story = {
	args: { width: 1000 },
	play: async ({ canvas, canvasElement }) => {
		await asked(canvasElement, question(false));
		const bubble = canvas.getByText(LONG).closest("[data-fleet-bubble]");
		const box = canvasElement.querySelector("[data-chat-box]");
		const row = box?.parentElement?.getBoundingClientRect();
		const pane = canvasElement
			.querySelector("[data-theme-surface]")
			?.getBoundingClientRect();
		if (!bubble || !box || !row || !pane) throw new Error("Nothing is drawn");
		await expect(box.getBoundingClientRect().width).toBe(
			bubble.getBoundingClientRect().width,
		);
		await expect(row.left - pane.left).toBe(pane.right - row.right);
	},
};

/** One Return, and the Draft is the user's message, in the same place, under "Driver". */
export const ReturnSends: Story = {
	play: async ({ canvas, canvasElement }) => {
		await asked(canvasElement);
		await read();
		await expect(canvas.getByText("Driver suggestions")).toBeVisible();
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(typeAnswer).toHaveBeenCalledTimes(1));
		await waitFor(() =>
			expect(canvasElement.querySelector("[data-find-item]")).not.toBeNull(),
		);
		await waitFor(() =>
			expect(canvasElement.querySelector("[data-fleet-draft]")).toBeNull(),
		);
		await waitFor(() => expect(canvas.getByText("Driver")).toBeVisible());
	},
};

/** The user's own words take their place, and they are back once the user erases them. */
export const TypingHidesThem: Story = {
	play: async ({ canvasElement }) => {
		const { drafts } = await asked(canvasElement);
		await userEvent.keyboard("No");
		await waitFor(() => expect(drafts()).toEqual([]));
		await userEvent.keyboard("{Backspace}{Backspace}");
		await waitFor(() => expect(drafts()).toHaveLength(4));
	},
};

/** A screenshot dropped on a Draft was once typed into the terminal behind it. */
export const FilesDroppedAnywhereGoInTheMessage: Story = {
	play: async ({ canvas, canvasElement }) => {
		const { box, drafts } = await asked(canvasElement);
		const places = [drafts()[0], canvas.getByText(/^Draw the icon/), box];
		for (const [before, place] of places.entries()) {
			const dataTransfer = new DataTransfer();
			dataTransfer.items.add(new File(["x"], `${before}.png`));
			place.dispatchEvent(
				new DragEvent("drop", {
					dataTransfer,
					bubbles: true,
					cancelable: true,
				}),
			);
			await waitFor(() =>
				expect(canvasElement.querySelector("[data-files]")).toHaveAttribute(
					"data-files",
					String(before + 1),
				),
			);
		}
	},
};

/** The message box says that it takes the file, wherever on the chat the user holds it. */
export const AFileHeldOverTheChat: Story = {
	play: async ({ canvas, canvasElement }) => {
		const { drafts } = await asked(canvasElement);
		const hold = (place: Element) => {
			const dataTransfer = new DataTransfer();
			dataTransfer.items.add(new File(["x"], "one.png"));
			place.dispatchEvent(
				new DragEvent("dragover", {
					dataTransfer,
					bubbles: true,
					cancelable: true,
				}),
			);
		};
		const box = canvasElement.querySelector("[data-chat-box]");
		const says = (words: string) =>
			canvasElement.querySelector(`[data-placeholder="${words}"]`);
		for (const place of [drafts()[0], canvas.getByText(/^Draw the icon/)]) {
			hold(place);
			await waitFor(() => expect(says("Drop to attach")).not.toBeNull());
			await expect(box).toHaveAttribute("data-dropping");
			place.dispatchEvent(new DragEvent("dragleave", { bubbles: true }));
			await waitFor(() => expect(says("Reply")).not.toBeNull());
			await expect(box).not.toHaveAttribute("data-dropping");
		}
	},
};
