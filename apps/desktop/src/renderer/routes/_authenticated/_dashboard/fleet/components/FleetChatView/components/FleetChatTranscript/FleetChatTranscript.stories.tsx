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
