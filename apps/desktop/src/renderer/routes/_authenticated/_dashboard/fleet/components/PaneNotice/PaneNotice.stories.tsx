import type { Meta, StoryObj } from "@storybook/react-vite";
import { PaneNotice } from "./PaneNotice";

const meta = {
	component: PaneNotice,
	decorators: [
		(Story) => (
			<div className="flex w-[640px] justify-center bg-background p-4">
				<Story />
			</div>
		),
	],
	args: { label: "This session ended" },
} satisfies Meta<typeof PaneNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SessionEnded: Story = {};

export const NeedsHim: Story = {
	args: {
		label: "Not sent: the screen changed",
		note: "“yes⏎”",
		isAmber: true,
		children: (
			<button
				type="button"
				className="rounded-full bg-foreground/10 px-2.5 py-0.5 font-medium"
			>
				Send
			</button>
		),
	},
};
