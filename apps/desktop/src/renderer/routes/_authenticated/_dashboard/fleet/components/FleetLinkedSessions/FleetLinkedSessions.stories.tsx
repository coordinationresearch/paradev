import type { Meta, StoryObj } from "@storybook/react-vite";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import type { FleetLink } from "shared/types/fleet-links";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { FleetLinkedSessions } from "./FleetLinkedSessions";
import { LinkedSessionsFrame } from "./storybook/LinkedSessionsFrame";

const HERE = "pages";
const to = (id: string, minute: number): FleetLink => ({
	from: HERE,
	to: id,
	at: minute * 60_000,
	kind: "mention",
	text: "",
});

function Row({ links, width = 560 }: { links: FleetLink[]; width?: number }) {
	return (
		<LinkedSessionsFrame links={links}>
			<div className="p-3" style={{ width }}>
				<FleetLinkedSessions workspaceId={HERE} isActive />
			</div>
		</LinkedSessionsFrame>
	);
}

const meta = {
	component: Row,
	beforeEach: () => prepareSidebarStory(),
	args: { links: [to("icons", 1)] },
} satisfies Meta<typeof Row>;

export default meta;
type Story = StoryObj<typeof meta>;

const pills = (root: HTMLElement) =>
	[...root.querySelectorAll("[data-linked-session]")].map(
		(pill) => pill.textContent,
	);

export const One: Story = {
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(pills(canvasElement)).toEqual(["🏃🏔️ App icons30m"]),
		);
	},
};

/** The newest two, and the others behind a number. An archived one has nothing to go back to. */
export const Many: Story = {
	args: {
		links: [
			to("long", 1),
			to("webhooks", 2),
			to("exports", 5),
			to("icons", 3),
			to("refunds", 4),
		],
	},
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(pills(canvasElement)).toEqual([
				"✋🧮 Refund rounding40m",
				"🏃🏔️ App icons30m",
			]),
		);
		await userEvent.click(within(canvasElement).getByText("+2"));
		await waitFor(() => expect(pills(document.body)).toHaveLength(4));
		const list = within(document.body).getByRole("dialog");
		expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
		expect(list).toHaveFocus();
	},
};

/** The names give way, never the times, and each keeps enough to tell it by. */
export const InANarrowChat: Story = {
	args: { links: [to("long", 2), to("icons", 1)], width: 300 },
	play: async ({ canvasElement }) => {
		const time = await within(canvasElement).findByText("12m");
		await waitFor(() => expect(time).toBeVisible());
		const row = canvasElement.querySelector("nav");
		expect(row?.scrollWidth).toBeLessThanOrEqual(row?.clientWidth ?? 0);
		for (const name of canvasElement.querySelectorAll("[data-linked-name]"))
			expect(name.clientWidth).toBeGreaterThan(40);
	},
};

/** A session that moved to another Mac has a new ID and the same branch. */
export const AfterAMove: Story = {
	args: { links: [to("icons-before-its-move", 1)] },
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(pills(canvasElement)).toEqual(["🏃🏔️ App icons30m"]),
		);
	},
};

export const None: Story = {
	args: { links: [] },
	play: async ({ canvasElement }) => {
		expect(canvasElement.querySelector("nav")).toBeNull();
	},
};
