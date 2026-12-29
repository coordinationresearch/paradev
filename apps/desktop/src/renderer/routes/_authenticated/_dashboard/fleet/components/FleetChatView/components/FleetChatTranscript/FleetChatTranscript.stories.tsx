import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { freezeNow } from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/ToolCallRow/fixtures";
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
import { FleetChatTranscript } from "./FleetChatTranscript";

function twoTurns(last: "completed" | "running") {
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
	if (last === "completed")
		chat.agent("Done. A second build takes 50 seconds.");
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

export const TurnInProgress: Story = {
	beforeEach: () => freezeNow(IN_PROGRESS.later(12)),
	args: {
		snapshot: IN_PROGRESS.snapshot(),
		outbox: [outboxEntry("Then time it again.", "queued", "sent")],
	},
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
