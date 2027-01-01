import type { Meta, StoryObj } from "@storybook/react-vite";
import { FLEET_SIDEBAR_PANEL_CLASS } from "renderer/routes/_authenticated/_dashboard/fleet/utils/flatShell";
import { expect, fn, screen, userEvent, within } from "storybook/test";
import { RelaunchButton } from "./RelaunchButton";

const meta = {
	component: RelaunchButton,
	args: { onRelaunch: fn() },
	decorators: [
		(Story) => (
			<div className={`${FLEET_SIDEBAR_PANEL_CLASS} flex w-70 p-2`}>
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof RelaunchButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Pending: Story = {
	args: { relaunch: { version: "2.1.0", state: "pending", changes: 12 } },
	play: async ({ args, canvasElement }) => {
		const row = within(canvasElement).getByRole("button", {
			name: "12 changes waiting",
		});
		await expect(row).toHaveTextContent("12");
		await userEvent.click(row);
		await expect(args.onRelaunch).toHaveBeenCalledTimes(1);
	},
};

/** The build that runs, or the one that waits, doesn't say how many commits it has. */
export const PendingWithNoCount: Story = {
	args: { relaunch: { version: "2.1.0", state: "pending" } },
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByRole("button", { name: "New build waiting" }),
		).toHaveTextContent("");
	},
};

export const Relaunching: Story = {
	args: { relaunch: { version: "2.1.0", state: "asked" } },
	play: async ({ args, canvasElement }) => {
		await userEvent.click(within(canvasElement).getByRole("button"));
		await expect(args.onRelaunch).not.toHaveBeenCalled();
	},
};

export const Refused: Story = {
	args: {
		relaunch: {
			version: "2.1.0",
			state: "refused",
			reason: "Paradev Fleet 2.1.0 staged; its pty-daemon doesn't answer",
		},
	},
	play: async ({ args, canvasElement }) => {
		const row = within(canvasElement).getByRole("button");
		await userEvent.hover(row);
		await expect(await screen.findByRole("tooltip")).toHaveTextContent(
			"its pty-daemon doesn't answer.Click to try again.",
		);
		await userEvent.click(row);
		await expect(args.onRelaunch).toHaveBeenCalledTimes(1);
	},
};

export const Dropped: Story = {
	args: {
		relaunch: {
			version: "2.1.0",
			state: "dropped",
			reason: "the staged Paradev Fleet can't be installed alone",
		},
	},
	play: async ({ args, canvasElement }) => {
		await userEvent.click(within(canvasElement).getByRole("button"));
		await expect(args.onRelaunch).not.toHaveBeenCalled();
	},
};
