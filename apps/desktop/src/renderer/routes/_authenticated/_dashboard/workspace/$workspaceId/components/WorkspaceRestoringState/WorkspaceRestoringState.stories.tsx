import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { WorkspaceRestoringState } from "./WorkspaceRestoringState";

const meta = {
	title: "Desktop/Workspace/WorkspaceRestoringState",
	component: WorkspaceRestoringState,
	parameters: { layout: "fullscreen" },
	args: { name: "💡 Answer ideas", agent: { label: "Claude" } },
} satisfies Meta<typeof WorkspaceRestoringState>;

export default meta;

export const Restoring: StoryObj<typeof meta> = {
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByText("Resuming Claude…"),
		).toBeVisible();
	},
};
