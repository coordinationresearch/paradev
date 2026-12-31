import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, within } from "storybook/test";
import { TAKE } from "../../../../utils/fleetAsks";
import { SuggestionRow } from "./SuggestionRow";

const LONG =
	"Yes, ship the blue icon now, keep the red one for the beta, and tell the design channel once both builds are out";

const meta = {
	component: SuggestionRow,
	decorators: [
		(Story) => (
			<div className="w-[640px] max-w-full overflow-hidden rounded-md bg-muted/60">
				<Story />
			</div>
		),
	],
	args: { n: TAKE, text: "Yes", onPress: fn() },
} satisfies Meta<typeof SuggestionRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Recommended: Story = {};

export const Suggested: Story = {
	args: { n: 1, text: "Yes, and the red one", onEdit: fn() },
	play: async ({ args, canvasElement }) => {
		const row = within(canvasElement);
		const pencil = row.getByRole("button", { name: /^Edit/ });
		await expect(pencil).toHaveStyle({ opacity: 0 });
		pencil.focus();
		await expect(pencil).toHaveStyle({ opacity: 1 });
		await userEvent.keyboard("{Enter}");
		await expect(args.onEdit).toHaveBeenCalledTimes(1);
		await expect(args.onPress).not.toHaveBeenCalled();
	},
};

export const YourEdit: Story = {
	args: { n: 2, text: "Tell them on Monday", isHis: true, onEdit: fn() },
};

export const EditFirst: Story = {
	args: {
		n: 2,
		text: "Tell the design channel first",
		sends: false,
		onEdit: fn(),
	},
};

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
