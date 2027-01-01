import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { FleetMovingState } from "./FleetMovingState";

const meta = {
	title: "Desktop/Fleet/FleetMovingState",
	component: FleetMovingState,
	parameters: { layout: "fullscreen" },
	args: { name: "🧪 Move trial", to: "Brain" },
} satisfies Meta<typeof FleetMovingState>;

export default meta;

export const Moving: StoryObj<typeof meta> = {
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByText("Moving to Brain…"),
		).toBeVisible();
	},
};
