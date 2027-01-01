import type { Meta, StoryObj } from "@storybook/react-vite";
import { formatDateTime, formatRelativeOrDate } from "@superset/i18n/format";
import { freezeTime } from "renderer/lib/storybook/freezeTime";
import { expect, screen, userEvent, within } from "storybook/test";
import { TimeAgo } from "./TimeAgo";

const NOW = new Date(2026, 11, 30, 12);
const FIVE_MINUTES_AGO = NOW.getTime() - 5 * 60_000;

const meta = {
	component: TimeAgo,
	parameters: { layout: "centered" },
	beforeEach: () => freezeTime(NOW),
	args: { at: FIVE_MINUTES_AGO },
} satisfies Meta<typeof TimeAgo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Recent: Story = {
	play: async ({ canvasElement }) => {
		const time = within(canvasElement).getByText(
			formatRelativeOrDate(FIVE_MINUTES_AGO, NOW),
		);
		await userEvent.hover(time);
		await expect(await screen.findByRole("tooltip")).toHaveTextContent(
			formatDateTime(FIVE_MINUTES_AGO).replace(/\s+/g, " "),
		);
	},
};

export const PastAWeek: Story = { args: { at: new Date(2026, 10, 3) } };
