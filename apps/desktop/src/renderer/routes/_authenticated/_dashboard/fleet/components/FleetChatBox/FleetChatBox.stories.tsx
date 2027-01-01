import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	PromptInput,
	PromptInputProvider,
	usePromptInputController,
} from "@superset/ui/ai-elements/prompt-input";
import { claudeIcon } from "@superset/ui/icons/preset-icons";
import { cn } from "@superset/ui/utils";
import { ArrowUpIcon } from "lucide-react";
import { type CSSProperties, useState } from "react";
import { UndoMount } from "renderer/commandPalette/ui/UndoMount";
import { useUndoStack } from "renderer/stores/undo-stack";
import { expect, fn, userEvent, waitFor } from "storybook/test";
import { TiptapPromptEditor } from "../../../workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/components/TerminalRichInput/components/TiptapPromptEditor";
import { textEdge } from "../../utils/arrowKeys";
import { SPRINGS } from "../../utils/spring";
import { FleetArchiveButton } from "../FleetArchiveButton";
import {
	FLEET_CHAT_EDITOR_CLASSNAME,
	FLEET_CHAT_FORM_CLASSNAME,
	FLEET_CHAT_MARK_CLASSNAME,
	FLEET_SEND_CLASSNAME,
	FleetChatBox,
	FleetChatRow,
	FleetSendSlot,
} from ".";

function Box({
	canArchive = false,
	isAtEnd = true,
	placeholder = "Reply",
	onEdge,
}: {
	canArchive?: boolean;
	isAtEnd?: boolean;
	placeholder?: string;
	onEdge?: (edge: "left" | "right") => void;
}) {
	const { textInput } = usePromptInputController();
	return (
		<FleetChatBox
			isAtEnd={isAtEnd}
			text={textInput.value}
			mark={
				<button
					type="button"
					aria-label="Agent"
					className={FLEET_CHAT_MARK_CLASSNAME}
				>
					<img src={claudeIcon} alt="" />
				</button>
			}
			placeholder={placeholder}
			staysOpen={false}
			onFocusInput={textInput.focus}
		>
			<PromptInput
				onSubmit={() => {}}
				onKeyDown={(event) => {
					const edge = textEdge(event);
					if (edge) onEdge?.(edge);
				}}
				className={FLEET_CHAT_FORM_CLASSNAME}
			>
				<FleetChatRow
					send={
						<FleetSendSlot
							isOpen={textInput.value.trim() !== ""}
							hasRest={canArchive}
							rest={
								<FleetArchiveButton workspaceId="w1" isShown={canArchive} />
							}
						>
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
						placeholder={placeholder}
					/>
				</FleetChatRow>
			</PromptInput>
		</FleetChatBox>
	);
}

const meta = {
	component: Box,
	decorators: [
		(Story) => (
			<PromptInputProvider>
				<div
					data-theme-surface="chat"
					className="relative h-60 w-[560px] overflow-hidden bg-background text-sm"
				>
					{Array.from(
						{ length: 12 },
						(_, line) => `Line ${line + 1} of the chat behind the box.`,
					).map((line) => (
						<p key={line}>{line}</p>
					))}
					<div className="absolute inset-x-3 bottom-3">
						<Story />
					</div>
				</div>
			</PromptInputProvider>
		),
	],
} satisfies Meta<typeof Box>;

export default meta;
type Story = StoryObj<typeof meta>;

const ready = (canvasElement: HTMLElement, selector: string) =>
	waitFor(() => {
		const found = canvasElement.querySelector<HTMLElement>(selector);
		if (!found) throw new Error(`${selector} isn't ready`);
		return found;
	});

export const OneLineUntilItWraps: Story = {
	play: async ({ canvasElement }) => {
		const box = await ready(canvasElement, ".group\\/chat-box");
		const input = await ready(canvasElement, "[contenteditable='true']");
		await waitFor(() => expect(box.clientHeight).toBe(36));
		await userEvent.click(input);
		await userEvent.keyboard("Run the suite");
		await expect(box.clientHeight).toBe(36);
		await userEvent.keyboard(
			" again, and then tell me which of the tests were slow and what each one waits for",
		);
		await waitFor(() => expect(box.clientHeight).toBe(56));
	},
};

export const TheAgentsCircleIsPartOfTheBox: Story = {
	args: { isAtEnd: false },
	play: async ({ canvas, canvasElement }) => {
		const box = await ready(canvasElement, ".group\\/chat-box");
		const input = await ready(canvasElement, "[contenteditable='true']");
		const circle = canvas.getByLabelText("Agent");
		await userEvent.click(input);
		await userEvent.keyboard("One{Shift>}{Enter}{/Shift}Two");
		await waitFor(() => expect(box.clientHeight).toBe(56));
		const [at, beside] = [circle, box].map((one) =>
			one.getBoundingClientRect(),
		);
		await expect(at.bottom).toBe(beside.bottom);
		await expect(beside.left - at.right).toBe(8);
		await userEvent.click(circle);
		await expect(box.dataset.resting).toBeUndefined();
		await userEvent.click(canvas.getByText(/^Line 1 /));
		await waitFor(() => expect(box.dataset.resting).toBeDefined());
	},
};

function FirstMessageBox() {
	const [isUnused, setIsUnused] = useState(false);
	return (
		<>
			<button type="button" onClick={() => setIsUnused(true)}>
				Read an empty chat
			</button>
			<Box placeholder={isUnused ? "Message Claude" : "Reply"} />
		</>
	);
}

export const NamesTheAgentOnceTheChatReadsEmpty: Story = {
	render: () => <FirstMessageBox />,
	play: async ({ canvas, canvasElement }) => {
		await ready(canvasElement, "[data-placeholder='Reply']");
		await userEvent.click(canvas.getByText("Read an empty chat"));
		await ready(canvasElement, "[data-placeholder='Message Claude']");
	},
};

export const GrowsBeforeTheNewLineShows: Story = {
	play: async ({ canvasElement }) => {
		const box = await ready(canvasElement, ".group\\/chat-box");
		const input = await ready(canvasElement, "[contenteditable='true']");
		await userEvent.click(input);
		await userEvent.keyboard("One");
		await waitFor(() => expect(box.clientHeight).toBe(36));
		await new Promise((resolve) => setTimeout(resolve, SPRINGS.list.ms));
		const painted = new Set<number>();
		const observer = new ResizeObserver(() => painted.add(box.clientHeight));
		observer.observe(input);
		await waitFor(() => expect(painted).toContain(36));
		await userEvent.keyboard("{Shift>}{Enter}{/Shift}");
		await waitFor(() => expect(painted).toContain(56));
		observer.disconnect();
		await expect([...painted]).toEqual([36, 56]);
	},
};

export const FitsAShortPane: Story = {
	decorators: [
		(Story) => (
			<div style={{ "--chat-room": "50px" } as CSSProperties}>
				<Story />
			</div>
		),
	],
	play: async ({ canvasElement }) => {
		const box = await ready(canvasElement, ".group\\/chat-box");
		const input = await ready(canvasElement, "[contenteditable='true']");
		await userEvent.click(input);
		await userEvent.keyboard("One{Shift>}{Enter}{/Shift}Two");
		await waitFor(() => expect(box.clientHeight).toBe(50));
		const scroller = input.closest(".overflow-y-auto");
		await waitFor(() =>
			expect(scroller?.scrollHeight).toBeGreaterThan(
				scroller?.clientHeight ?? 0,
			),
		);
	},
};

export const SendComesWithWords: Story = {
	play: async ({ canvasElement }) => {
		const input = await ready(canvasElement, "[contenteditable='true']");
		const slot = await ready(canvasElement, "[data-send-slot]");
		const shown = () => slot.dataset.sendSlot;
		await expect(shown()).toBe("");
		await userEvent.click(input);
		await userEvent.keyboard("Run");
		await waitFor(() => expect(shown()).toBe("open"));
		await userEvent.keyboard("{Backspace}{Backspace}{Backspace}");
		await waitFor(() => expect(shown()).toBe(""));
	},
};

export const ArchiveInAFinishedSession: Story = {
	args: { canArchive: true },
	play: async ({ canvasElement }) => {
		const input = await ready(canvasElement, "[contenteditable='true']");
		const slot = await ready(canvasElement, "[data-send-slot]");
		const [send, archive] = ["Send", "Archive"].map((name) =>
			slot.querySelector(`[aria-label="${name}"]`),
		);
		const usable = () =>
			[send, archive].map((button) => !button?.closest("[inert]"));
		await expect(usable()).toEqual([false, true]);
		await userEvent.click(input);
		await userEvent.keyboard("Run");
		await waitFor(() => expect(usable()).toEqual([true, false]));
		await userEvent.keyboard("{Backspace}{Backspace}{Backspace}");
		await waitFor(() => expect(usable()).toEqual([false, true]));
	},
};

export const ArrowsLeaveOnlyAtTheEndsOfTheText: Story = {
	args: { onEdge: fn() },
	play: async ({ args, canvasElement }) => {
		const input = await ready(canvasElement, "[contenteditable='true']");
		await userEvent.click(input);
		await userEvent.keyboard("{ArrowLeft}{ArrowRight}");
		await expect(args.onEdge).toHaveBeenNthCalledWith(1, "left");
		await expect(args.onEdge).toHaveBeenNthCalledWith(2, "right");
		await userEvent.keyboard("Hi{ArrowLeft}{ArrowRight}");
		await expect(args.onEdge).toHaveBeenCalledTimes(2);
		await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
		await expect(args.onEdge).toHaveBeenCalledTimes(2);
		await userEvent.keyboard("{ArrowRight}");
		await expect(args.onEdge).toHaveBeenCalledTimes(3);
		getSelection()?.modify("move", "backward", "documentboundary");
		await userEvent.keyboard("{ArrowLeft}");
		await expect(args.onEdge).toHaveBeenNthCalledWith(4, "left");
	},
};

export const ArrowsFollowRightToLeftText: Story = {
	args: { onEdge: fn() },
	play: async ({ args, canvasElement }) => {
		const input = await ready(canvasElement, "[contenteditable='true']");
		input.dir = "rtl";
		await userEvent.click(input);
		await userEvent.keyboard("שלום");
		await userEvent.keyboard("{ArrowRight}");
		await expect(args.onEdge).not.toHaveBeenCalled();
		getSelection()?.modify("move", "forward", "documentboundary");
		await userEvent.keyboard("{ArrowLeft}");
		await expect(args.onEdge).toHaveBeenCalledTimes(1);
		await expect(args.onEdge).toHaveBeenLastCalledWith("left");
	},
};

/** ⌘Z takes back whichever came last: the archive, or what the user wrote. */
export const UndoesAnArchiveFromTheBox: Story = {
	args: { canArchive: true },
	decorators: [
		(Story) => (
			<>
				<UndoMount />
				<Story />
			</>
		),
	],
	play: async ({ canvasElement }) => {
		const input = await ready(canvasElement, "[contenteditable='true']");
		const undone = fn();
		await userEvent.click(input);
		await userEvent.keyboard("An older draft");
		await new Promise((resolve) => setTimeout(resolve, 20));
		useUndoStack.getState().push({ id: "archive", undo: undone });
		await new Promise((resolve) => setTimeout(resolve, 20));
		await userEvent.keyboard("{Meta>}z{/Meta}");
		await expect(undone).toHaveBeenCalledTimes(1);
		await expect(input).toHaveTextContent("An older draft");
		useUndoStack.getState().push({ id: "archive", undo: undone });
		await new Promise((resolve) => setTimeout(resolve, 20));
		await userEvent.keyboard(" and more");
		await userEvent.keyboard("{Meta>}z{/Meta}");
		await expect(undone).toHaveBeenCalledTimes(1);
		await expect(input).not.toHaveTextContent("and more");
		useUndoStack.getState().remove("archive");
	},
};
