import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { WorkspaceEmptyState } from "./WorkspaceEmptyState";

const session = {
	terminalId: "t1",
	agentLabel: "Claude",
	endedAt: Date.now() - 3 * 60 * 60_000,
};
const onRestore = fn();

const meta = {
	title: "Desktop/Workspace/WorkspaceEmptyState",
	component: WorkspaceEmptyState,
	parameters: { layout: "fullscreen" },
	args: {
		onOpenBrowser: fn(),
		onOpenChanges: fn(),
		onOpenChat: fn(),
		onOpenQuickOpen: fn(),
		onOpenTerminal: fn(),
	},
} satisfies Meta<typeof WorkspaceEmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NothingToResume: Story = {};

export const Resumable: Story = {
	args: { restore: { sessions: [session], onRestore } },
	play: async ({ canvasElement }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", {
				name: "Resume Claude 3 hours ago",
			}),
		);
		await expect(onRestore).toHaveBeenCalledWith(session);
	},
};
