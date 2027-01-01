import type { Meta, StoryObj } from "@storybook/react-vite";
import { freezeTime } from "renderer/lib/storybook/freezeTime";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { expect, userEvent, within } from "storybook/test";
import type { LinkCard as Card } from "../../../../../../utils/sessionLinks";
import { LinkedSessionsFrame } from "../../../../../FleetLinkedSessions/storybook/LinkedSessionsFrame";
import { LinkCard } from "./LinkCard";

const AT = new Date(2026, 11, 24, 17, 1).getTime();
const NOW = new Date(AT + 20 * 60_000);
const card = (lines: Card["lines"], sessionId = "icons"): Card => ({
	id: `fleet-link:${sessionId}:${AT}`,
	sessionId,
	at: AT,
	lines,
});

const meta = {
	component: LinkCard,
	beforeEach: () => {
		const restoreSidebar = prepareSidebarStory();
		const restoreTime = freezeTime(NOW);
		return () => {
			restoreTime();
			restoreSidebar();
		};
	},
	args: {
		card: card([
			{
				kind: "owner",
				at: AT,
				text: "you can go check in with App icons because we've now finalized all the locations…",
			},
			{
				kind: "in",
				at: AT + 60_000,
				text: "The page's red reads better for the sun than the icon's pinker one.",
			},
		]),
	},
	decorators: [
		(Story) => (
			<LinkedSessionsFrame links={[]}>
				<div className="w-[420px] max-w-full p-4">
					<Story />
				</div>
			</LinkedSessionsFrame>
		),
	],
} satisfies Meta<typeof LinkCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Mentioned: Story = {
	play: async ({ canvasElement }) => {
		const drawn = within(canvasElement);
		const name = await drawn.findByRole("button", {
			name: "Shop icon 🏔️ App icons",
		});
		await expect(name).toBeVisible();
		const writer = drawn.getByText("You said there");
		await expect(writer).toBeVisible();
		await expect(drawn.getByText("It wrote")).toBeVisible();
		await expect(drawn.getByText("20m ago")).toBeVisible();
		for (const part of [name, writer])
			await expect(part).toHaveStyle({ fontSize: "14px", lineHeight: "20px" });
		const middle = (part: Element) => {
			const { top, height } = part.getBoundingClientRect();
			return top + height / 2;
		};
		const time = canvasElement.querySelector("time") as HTMLElement;
		await expect(Math.abs(middle(time) - middle(name))).toBeLessThan(1);
	},
};

export const Told: Story = {
	args: {
		card: card([
			{ kind: "out", at: AT, text: "Use this page's red for the sun." },
		]),
	},
	play: async ({ canvasElement }) => {
		await expect(canvasElement).toHaveTextContent(
			/Told\s*🏔️ App icons.*“Use this page's red for the sun.”/,
		);
		await expect(canvasElement).not.toHaveTextContent("This session wrote");
	},
};

/** Only the last three until the user asks for the rest. */
export const LongExchange: Story = {
	args: {
		card: card(
			[1, 2, 3, 4, 5].map((n) => ({
				kind: n % 2 ? ("in" as const) : ("out" as const),
				at: AT + n * 60_000,
				text: n === 4 ? "Both pages. ".repeat(40).trim() : `Message ${n}`,
			})),
		),
	},
	play: async ({ canvasElement }) => {
		const drawn = within(canvasElement);
		expect(drawn.queryByText(/Message 1/)).toBeNull();
		await userEvent.click(await drawn.findByText("+2 earlier"));
		await expect(drawn.getByText(/Message 1/)).toBeVisible();
	},
};

export const FromAClosedSession: Story = {
	args: { card: card([{ kind: "in", at: AT, text: "Done here." }], "gone") },
};
