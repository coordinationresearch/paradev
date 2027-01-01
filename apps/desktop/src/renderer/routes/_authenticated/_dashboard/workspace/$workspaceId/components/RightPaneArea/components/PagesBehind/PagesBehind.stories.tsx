import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties } from "react";
import { freezeTime } from "renderer/lib/storybook/freezeTime";
import { expect, within } from "storybook/test";
import { PagesBehind } from "./PagesBehind";

const NOW = new Date(2026, 11, 31, 17, 17);
const MINUTE_MS = 60_000;

const meta = {
	component: PagesBehind,
	beforeEach: () => freezeTime(NOW),
	args: { since: NOW.getTime() - 14 * MINUTE_MS },
	decorators: [
		(Story) => (
			<div
				className="h-32 w-80 rounded-md border border-border bg-background"
				style={{ "--tab-bar-inset": "34px" } as CSSProperties}
			>
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof PagesBehind>;
export default meta;

type Story = StoryObj<typeof meta>;

export const MinutesBehind: Story = {
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByText("Pages from 14m ago"),
		).toBeVisible();
	},
};

export const AfterASleep: Story = {
	args: { since: NOW.getTime() - 22 * 60 * MINUTE_MS },
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByText("Pages from 22h ago"),
		).toBeVisible();
	},
};
