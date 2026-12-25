import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { UnsentKeysNotice } from "./UnsentKeysNotice";

const meta = {
	component: UnsentKeysNotice,
	decorators: [
		(Story) => (
			<div className="flex w-[640px] justify-end bg-background p-3">
				<Story />
			</div>
		),
	],
	args: {
		keys: "yes⏎",
		reason: "changed",
		canSend: true,
		onSend: fn(),
		onDiscard: fn(),
	},
} satisfies Meta<typeof UnsentKeysNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ScreenChanged: Story = {};

export const MayNotHaveArrived: Story = { args: { reason: "in-doubt" } };

export const StillACopy: Story = { args: { canSend: false } };

export const NarrowPaneLongText: Story = {
	args: { keys: "run the whole test suite again, then land it⏎" },
	decorators: [
		(Story) => (
			<div className="flex w-72 justify-end">
				<Story />
			</div>
		),
	],
	play: async ({ canvasElement, args }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Discard" }),
		);
		await expect(args.onDiscard).toHaveBeenCalled();
	},
};
