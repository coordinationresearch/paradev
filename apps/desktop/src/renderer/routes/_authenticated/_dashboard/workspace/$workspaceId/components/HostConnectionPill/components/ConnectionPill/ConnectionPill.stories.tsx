import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { LuMonitorOff } from "react-icons/lu";
import { expect, fn, userEvent, within } from "storybook/test";
import { ConnectionPill } from "./ConnectionPill";

const meta = {
	component: ConnectionPill,
	decorators: [
		(Story) => (
			<div className="relative h-56 w-[640px] bg-background p-4 text-sm text-foreground">
				{Array.from({ length: 9 }, (_, line) => `line-${line}`).map((line) => (
					<div key={line} className="truncate font-mono">
						$ bun test packages/workspace-client --only-failures --bail
					</div>
				))}
				<Story />
			</div>
		),
	],
	args: {
		label: "Reconnecting…",
		detail: "We couldn't reach the device. Please try again in a moment.",
		hostName: "Studio",
		downSince: Date.now() - 42_000,
		dialing: true,
		actions: (
			<button
				type="button"
				className="shrink-0 rounded-full px-2.5 py-0.5 font-medium text-popover-foreground/90"
			>
				Host settings
			</button>
		),
		onRetry: fn<() => void>(),
	},
} as Meta<typeof ConnectionPill>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Reconnecting: Story = {
	play: async ({ args, canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("Studio")).toBeVisible();
		await expect(canvas.getByText(/^\d+:\d\d$/)).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "Retry" }));
		await expect(args.onRetry).toHaveBeenCalledOnce();
	},
};

export const Disconnected: Story = {
	args: { label: "Disconnected", dialing: false },
};

export const AccessDenied: Story = {
	args: {
		label: "Access denied",
		detail: "Check your access under Settings > Security on that device.",
		dialing: false,
		denied: true,
	},
};

export const LongHostName: Story = {
	args: { hostName: "Workstation in the back office next to the printer" },
};

/** Fleet: the pill for a terminal whose Mac doesn't answer. */
export const OldScreen: Story = {
	args: {
		label: "Connecting…",
		hostName: "Studio32",
		note: "screen from 18 hr. ago",
		actions: null,
	},
};

export const MacOffline: Story = {
	args: {
		label: "Studio32 is offline",
		hostName: null,
		downSince: null,
		note: "since 5:02 PM · screen from 18 hr. ago",
		actions: null,
	},
};

/** Once the Mac is gone: red, with its crossed-out icon where the spinner was. */
export const MacGone: Story = {
	args: {
		...MacOffline.args,
		offlineMark: <LuMonitorOff aria-hidden="true" className="size-4" />,
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("Studio32 is offline")).toBeVisible();
		await expect(canvas.queryByText(/^\d+:\d\d$/)).toBeNull();
	},
};

/** The Mac still answers Fleet, so only its Paradev is gone. */
export const ParadevOffline: Story = {
	args: {
		...MacGone.args,
		label: "Paradev is offline on Studio32",
		note: "screen from 7 hr. ago",
	},
};

export const InternetDown: Story = {
	args: {
		label: "Laptop's internet is down",
		hostName: null,
		actions: null,
	},
};

export const CatchingUp: Story = {
	args: {
		label: "Catching up…",
		hostName: "Studio32",
		downSince: null,
		actions: null,
		onRetry: null,
	},
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).queryByRole("button", { name: "Retry" }),
		).toBeNull();
	},
};

const inNarrowPane: Decorator = (Story) => (
	<div data-testid="pane" className="absolute inset-y-0 left-0 w-80">
		<Story />
	</div>
);

export const NarrowWorkspace: Story = {
	args: { label: "Verbindung wird wiederhergestellt…" },
	decorators: [inNarrowPane],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const pane = canvas.getByTestId("pane").getBoundingClientRect();
		const retry = canvas
			.getByRole("button", { name: "Retry" })
			.getBoundingClientRect();
		await expect(retry.right).toBeLessThanOrEqual(pane.right);
	},
};

export const NarrowOldScreen: Story = {
	args: OldScreen.args,
	decorators: [inNarrowPane],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText(/· Studio32$/)).toBeVisible();
		await expect(canvas.getByText("screen from 18 hr. ago")).toBeVisible();
		await expect(canvas.getByRole("button", { name: "Retry" })).toBeVisible();
	},
};

export const NarrowInternetDown: Story = {
	args: { ...InternetDown.args, note: "screen from 18 hr. ago" },
	decorators: [inNarrowPane],
};

const inNarrowestPane: Decorator = (Story) => (
	<div data-testid="pane" className="absolute inset-y-0 left-0 w-[277px]">
		<Story />
	</div>
);

/** The label wraps beside its mark and Retry, which stay on its row. */
export const NarrowestParadevOffline: Story = {
	args: ParadevOffline.args,
	decorators: [inNarrowestPane],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const label = canvas
			.getByText("Paradev is offline on Studio32")
			.getBoundingClientRect();
		const retry = canvas
			.getByRole("button", { name: "Retry" })
			.getBoundingClientRect();
		await expect(retry.left).toBeGreaterThan(label.right);
		await expect(retry.top).toBeLessThan(label.bottom);
	},
};

/** A name with no space to wrap at breaks instead of running under Retry. */
export const NarrowestLongName: Story = {
	args: {
		...ParadevOffline.args,
		label: "RenderFarmWorkstationNumberTwelveBasement is offline",
	},
	decorators: [inNarrowestPane],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const label = canvas.getByText(/is offline$/);
		const pane = canvas.getByTestId("pane").getBoundingClientRect();
		const retry = canvas
			.getByRole("button", { name: "Retry" })
			.getBoundingClientRect();
		await expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
		await expect(retry.left).toBeGreaterThan(
			label.getBoundingClientRect().right,
		);
		await expect(retry.right).toBeLessThanOrEqual(pane.right);
	},
};

/** The narrowest window, with a page beside the terminal. */
export const NarrowestInternetDown: Story = {
	args: InternetDown.args,
	decorators: [inNarrowestPane],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const pane = canvas.getByTestId("pane").getBoundingClientRect();
		const label = canvas.getByText("Laptop's internet is down");
		await expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
		const retry = canvas
			.getByRole("button", { name: "Retry" })
			.getBoundingClientRect();
		await expect(retry.right).toBeLessThanOrEqual(pane.right);
	},
};

export const NarrowAccessDenied: Story = {
	args: AccessDenied.args,
	decorators: [inNarrowPane],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const pane = canvas.getByTestId("pane").getBoundingClientRect();
		const retry = canvas
			.getByRole("button", { name: "Retry" })
			.getBoundingClientRect();
		await expect(
			canvas.getByRole("button", { name: "Host settings" }),
		).toBeVisible();
		await expect(retry.right).toBeLessThanOrEqual(pane.right);
	},
};
