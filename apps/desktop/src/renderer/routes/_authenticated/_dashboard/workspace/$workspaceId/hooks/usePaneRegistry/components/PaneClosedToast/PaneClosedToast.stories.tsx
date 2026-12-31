import type { Meta, StoryObj } from "@storybook/react-vite";
import { TerminalSquare } from "lucide-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { PaneClosedToast } from "./PaneClosedToast";

const meta = {
	component: PaneClosedToast,
	args: {
		icon: <TerminalSquare className="size-4" />,
		heading: "Terminal closed",
		titles: ["bun run dev"],
		durationMs: 600_000,
		onUndo: fn(),
	},
	parameters: { layout: "centered" },
} satisfies Meta<typeof PaneClosedToast>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneTerminal: Story = {
	play: async ({ args, canvasElement }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: /Undo/ }),
		);
		await expect(args.onUndo).toHaveBeenCalled();
	},
};

export const LongTitles: Story = {
	args: {
		heading: "3 terminals closed",
		titles: [
			"bun run dev",
			"bun test --watch src/renderer",
			"tail -f ~/.paradev/daemon.log",
		],
	},
};
