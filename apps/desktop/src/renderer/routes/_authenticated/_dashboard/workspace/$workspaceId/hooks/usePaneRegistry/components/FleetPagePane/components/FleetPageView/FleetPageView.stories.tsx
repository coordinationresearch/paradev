import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { expect, fn, userEvent, within } from "storybook/test";
import { FleetPageView } from "./FleetPageView";

const meta = {
	component: FleetPageView,
	args: {
		phase: "ready",
		isBusy: false,
		oldRevision: null,
		onShowNewest: fn(),
		onRetry: fn(),
		children: (
			<div className="size-full bg-card p-6 text-sm">
				Invented sidebar: how it looks now
			</div>
		),
	},
	decorators: [
		(Story, { parameters }) => (
			<div className={cn("h-96 w-[420px] border", parameters.frame)}>
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof FleetPageView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Newest: Story = {};

export const Loading: Story = { args: { phase: "loading", isBusy: true } };

export const OnItsWay: Story = {
	args: { phase: "loading", isAwaiting: true },
};

export const Copying: Story = {
	args: { phase: "loading", isAwaiting: true, wait: "copying" },
};

export const CannotReachTheOtherMac: Story = {
	args: { phase: "loading", isAwaiting: true, wait: "unreachable" },
};

export const DiskFull: Story = {
	args: { phase: "loading", isAwaiting: true, wait: "full" },
};

export const NotSentYet: Story = {
	args: { phase: "loading", isAwaiting: true, wait: "unsent" },
};

export const NewerVersionLoading: Story = { args: { isAwaiting: true } };

export const NewerVersionCannotCome: Story = {
	args: { isAwaiting: true, wait: "unreachable" },
};

const isCut = (element: Element) =>
	element.scrollWidth > element.clientWidth ||
	element.scrollHeight > element.clientHeight;

const NARROW = { frame: "h-60 w-[180px]" };

export const NarrowCannotReach: Story = {
	args: { phase: "loading", isAwaiting: true, wait: "unreachable" },
	parameters: NARROW,
	play: async ({ canvasElement }) => {
		await expect(isCut(within(canvasElement).getByText(/can't reach/))).toBe(
			false,
		);
	},
};

export const NarrowNewerVersionCannotCome: Story = {
	args: { isAwaiting: true, wait: "unreachable" },
	parameters: NARROW,
	play: async ({ canvasElement }) => {
		await expect(isCut(within(canvasElement).getByText(/can't reach/))).toBe(
			false,
		);
	},
};

export const NarrowDiskFull: Story = {
	args: { phase: "loading", isAwaiting: true, wait: "full" },
	parameters: NARROW,
	play: async ({ canvasElement }) => {
		await expect(isCut(within(canvasElement).getByText(/too full/))).toBe(
			false,
		);
	},
};

export const Wide: Story = {
	args: { phase: "loading", isAwaiting: true, wait: "unsent" },
	parameters: { frame: "w-[900px]" },
};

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

export const OlderVersion: Story = {
	args: { oldRevision: 1 },
	play: async ({ canvasElement, args }) => {
		const back = within(canvasElement).getByRole("button", {
			name: "Back to current",
		});
		await userEvent.click(back);
		await expect(args.onShowNewest).toHaveBeenCalledOnce();
	},
};
