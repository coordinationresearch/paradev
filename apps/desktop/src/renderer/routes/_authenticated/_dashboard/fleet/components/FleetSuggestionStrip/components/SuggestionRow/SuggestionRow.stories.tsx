import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, within } from "storybook/test";
import { SuggestionRow } from "./SuggestionRow";

const LONG =
	"Yes, ship the blue icon now, keep the red one for the beta, and tell the design channel once both builds are out";

const meta = {
	component: SuggestionRow,
	decorators: [
		(Story) => (
			<div className="w-[640px] max-w-full">
				<Story />
			</div>
		),
	],
	args: { text: "Yes", isSending: false, onTake: fn() },
} satisfies Meta<typeof SuggestionRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Recommended: Story = {};

export const Sending: Story = { args: { isSending: true } };

export const NarrowPaneLongText: Story = {
	args: { text: LONG },
	decorators: [
		(Story) => (
			<div className="w-56">
				<Story />
			</div>
		),
	],
	play: async ({ canvasElement }) => {
		const row = within(canvasElement).getByRole("button");
		await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
		await userEvent.hover(row);
		await expect(await screen.findByRole("tooltip")).toHaveTextContent(LONG);
	},
};
