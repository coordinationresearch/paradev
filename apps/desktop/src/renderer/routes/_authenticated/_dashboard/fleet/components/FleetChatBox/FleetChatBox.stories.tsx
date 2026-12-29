import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	PromptInput,
	PromptInputProvider,
	usePromptInputController,
} from "@superset/ui/ai-elements/prompt-input";
import type { ComponentProps, CSSProperties } from "react";
import { expect, fireEvent, userEvent, waitFor } from "storybook/test";
import { TiptapPromptEditor } from "../../../workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/components/TerminalRichInput/components/TiptapPromptEditor";
import {
	FLEET_CHAT_EDITOR_CLASSNAME,
	FLEET_CHAT_FORM_CLASSNAME,
	FleetChatBox,
	FleetChatRow,
} from "./FleetChatBox";

function Box(props: Pick<ComponentProps<typeof FleetChatBox>, "restAfterMs">) {
	const { textInput } = usePromptInputController();
	return (
		<FleetChatBox
			{...props}
			text={textInput.value}
			placeholder="Ask to make changes"
			staysOpen={false}
			onFocusInput={textInput.focus}
		>
			<PromptInput onSubmit={() => {}} className={FLEET_CHAT_FORM_CLASSNAME}>
				<FleetChatRow
					mark={<span className="size-3.5 rounded-full bg-foreground/30" />}
					send={
						<button
							type="submit"
							className="size-[23px] rounded-full bg-foreground/10"
							aria-label="Send"
						/>
					}
				>
					<TiptapPromptEditor
						cwd="/work/app"
						searchFiles={async () => []}
						slashCommands={[]}
						className={FLEET_CHAT_EDITOR_CLASSNAME}
						placeholder="Ask to make changes"
					/>
				</FleetChatRow>
			</PromptInput>
		</FleetChatBox>
	);
}

const meta = {
	component: Box,
	args: { restAfterMs: 150 },
	decorators: [
		(Story) => (
			<PromptInputProvider>
				<div className="relative h-60 w-[560px] overflow-hidden bg-background text-sm">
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
	args: { restAfterMs: 600_000 },
	play: async ({ canvasElement }) => {
		const box = await ready(canvasElement, ".group\\/chat-box");
		const input = await ready(canvasElement, "[contenteditable='true']");
		await waitFor(() => expect(box.clientHeight).toBe(40));
		await userEvent.click(input);
		await userEvent.keyboard("Run the suite");
		await expect(box.clientHeight).toBe(40);
		await userEvent.keyboard(
			" again, and then tell me which of the tests were slow and what each one waits for",
		);
		await waitFor(() => expect(box.clientHeight).toBe(60));
	},
};

export const FitsAShortPane: Story = {
	args: { restAfterMs: 600_000 },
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
		const scroller = box.querySelector(".overflow-y-auto");
		await waitFor(() =>
			expect(scroller?.scrollHeight).toBeGreaterThan(
				scroller?.clientHeight ?? 0,
			),
		);
	},
};

export const ShrinksInAPause: Story = {
	play: async ({ canvasElement }) => {
		const input = await ready(canvasElement, "[contenteditable='true']");
		const resting = () => canvasElement.querySelector("[data-resting]");
		await userEvent.click(input);
		await userEvent.keyboard("Run the suite");
		await waitFor(() => expect(resting()).toHaveTextContent("Run the suite"));
		await expect(input).toHaveFocus();
		await userEvent.keyboard(" again");
		await expect(resting()).toBeNull();
		await expect(input).toHaveTextContent("Run the suite again");
		await fireEvent.compositionStart(input);
		await expect(
			waitFor(() => expect(resting()).not.toBeNull(), { timeout: 400 }),
		).rejects.toThrow();
		await fireEvent.compositionEnd(input);
		await waitFor(() => expect(resting()).not.toBeNull());
	},
};
