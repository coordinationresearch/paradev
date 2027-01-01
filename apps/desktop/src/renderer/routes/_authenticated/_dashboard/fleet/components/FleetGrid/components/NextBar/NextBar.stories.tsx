import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { EMPTY_SLOTS } from "../../../../utils/assignSlots";
import { useCardRepliesStore } from "../../../../utils/cardReplies";
import { type Left, useGridSlotsStore } from "../../../../utils/gridSlots";
import { NextBar } from "./NextBar";

const left = (more: Partial<Left>) => () =>
	useGridSlotsStore.setState({
		left: [
			{
				workspaceId: "a",
				title: "Invoice totals",
				how: "sent",
				slot: 0,
				at: Date.now(),
				...more,
			},
		],
	});

const meta = {
	title: "Desktop/Fleet/NextBar",
	component: NextBar,
	parameters: { layout: "centered" },
	decorators: [
		(Story) => (
			<div className="flex h-[34px] w-[340px] bg-background">
				<Story />
			</div>
		),
	],
	beforeEach: () => {
		useCardRepliesStore.setState({ replies: {} });
		useGridSlotsStore.setState({
			slots: EMPTY_SLOTS,
			away: new Map(),
			left: [],
		});
	},
	args: { onBack: fn(), onKeysClosed: fn() },
} satisfies Meta<typeof NextBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Quiet: Story = {};

export const Keys: Story = {
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByRole("button", { name: "Keys" }));
		const first = await screen.findByText("Send the recommended answer");
		await waitFor(() => expect(first).toBeVisible());
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(args.onKeysClosed).toHaveBeenCalled());
	},
};

export const Sent: Story = { beforeEach: left({}) };

export const SentAWhileAgo: Story = {
	beforeEach: left({ at: 0 }),
	play: async ({ canvasElement }) => {
		await expect(within(canvasElement).getByText("Next")).toBeVisible();
	},
};

export const SendingSlowly: Story = {
	beforeEach: () => {
		left({ at: 0 })();
		useCardRepliesStore.setState({
			replies: {
				a: {
					draft: "",
					draftAt: 0,
					status: "sending",
					sending: "Yes",
					since: 0,
					at: 0,
				},
			},
		});
	},
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByText("Sending to Invoice totals"),
		).toBeVisible();
	},
};

export const Skipped: Story = { beforeEach: left({ how: "skipped" }) };

export const Failed: Story = {
	beforeEach: left({ how: "failed", at: 0, reason: "Its Mac didn't answer" }),
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("Not sent to Invoice totals")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: /Bring it/ }));
		await expect(args.onBack).toHaveBeenCalled();
	},
};
