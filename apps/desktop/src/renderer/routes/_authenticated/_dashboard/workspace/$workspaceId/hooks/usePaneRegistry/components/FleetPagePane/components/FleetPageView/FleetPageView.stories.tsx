import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { FleetPageView } from "./FleetPageView";

const NOW = Date.UTC(2026, 11, 23, 12);

const meta = {
	component: FleetPageView,
	args: {
		phase: "ready",
		isBusy: false,
		oldRevision: null,
		isQueued: false,
		canShowNewest: true,
		offered: null,
		copy: "fresh",
		now: NOW,
		onShowNewest: fn(),
		onRetry: fn(),
		onCheck: fn(),
		children: (
			<div className="size-full bg-card p-6 text-sm">
				Invented sidebar: how it looks now
			</div>
		),
	},
	decorators: [
		(Story) => (
			<div className="h-96 w-[420px] border">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof FleetPageView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Newest: Story = {};

export const Loading: Story = { args: { phase: "loading", isBusy: true } };

export const NotOnThisMac: Story = {
	args: { phase: "missing" },
	play: async ({ canvasElement, args }) => {
		await userEvent.tab();
		await userEvent.keyboard("{Enter}");
		await expect(args.onRetry).toHaveBeenCalledOnce();
		await expect(canvasElement).toContainElement(
			document.activeElement as HTMLElement,
		);
	},
};

export const CouldNotOpen: Story = { args: { phase: "failed" } };

export const TurnedOff: Story = { args: { phase: "off" } };

export const OlderVersion: Story = { args: { oldRevision: 1 } };

export const NewerVersionOffered: Story = {
	args: { offered: 3 },
	play: async ({ canvasElement, args }) => {
		const view = within(canvasElement).getByRole("button", { name: "View" });
		await userEvent.click(view);
		await expect(args.onShowNewest).toHaveBeenCalledOnce();
	},
};

export const Queued: Story = { args: { isQueued: true } };

export const OldCopy: Story = { args: { copy: NOW - 25 * 60_000 } };

export const NeverConfirmed: Story = { args: { copy: "never" } };

export const CheckFailed: Story = { args: { copy: "unchecked" } };
