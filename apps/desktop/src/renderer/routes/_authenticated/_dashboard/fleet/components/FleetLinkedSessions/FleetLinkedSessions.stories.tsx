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
			expect(pills(canvasElement)).toEqual(["🏔️ App icons30m🏃"]),
		);
		await expect(within(canvasElement).getByAltText("Shop icon")).toBeVisible();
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
				"B🧮 Refund rounding40m✋",
				"🏔️ App icons30m🏃",
			]),
		);
		await userEvent.click(within(canvasElement).getByText("+2"));
		await waitFor(() => expect(pills(document.body)).toHaveLength(4));
		const list = within(document.body).getByRole("dialog");
		expect(
			[...document.querySelectorAll("[data-session-project]")].map((icon) =>
				icon.getAttribute("title"),
			),
		).toEqual(["Books", "Shop", "Relay", "Shop"]);
		expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
		expect(list).toHaveFocus();
	},
};

/** The name gives way, never the time, and keeps enough to tell the session by. */
export const InANarrowChat: Story = {
	args: {
		links: [to("long", 3), to("icons", 2), to("webhooks", 1)],
		width: 300,
	},
	play: async ({ canvasElement }) => {
		const time = await within(canvasElement).findByText("12m");
		await waitFor(() => expect(time).toBeVisible());
		const row = canvasElement.querySelector("nav");
		expect(row?.scrollWidth).toBeLessThanOrEqual(row?.clientWidth ?? 0);
		for (const name of canvasElement.querySelectorAll("[data-linked-name]"))
			expect(name.clientWidth).toBeGreaterThan(60);
		await expect(within(canvasElement).getByText("+2")).toBeVisible();
	},
};

/** The least room that still shows two. */
export const TwoInLittleRoom: Story = {
	args: {
		links: [to("long", 3), to("icons", 2), to("webhooks", 1)],
		width: 384,
	},
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(pills(canvasElement)).toHaveLength(2));
		const row = canvasElement.querySelector("nav");
		expect(row?.scrollWidth).toBeLessThanOrEqual(row?.clientWidth ?? 0);
		for (const name of canvasElement.querySelectorAll("[data-linked-name]"))
			expect(name.clientWidth).toBeGreaterThan(50);
	},
};

/** The chat's words run on behind the pills, which stay readable over them. */
export const OverTheChat: Story = {
	args: { links: [to("icons", 2), to("refunds", 1)] },
	decorators: [
		(Story) => (
			<div className="relative w-[560px] text-sm leading-6">
				<p className="absolute inset-0 px-3">
					{"The rounding fix is in, and the totals match the invoices again. ".repeat(
						4,
					)}
				</p>
				<div className="relative">
					<Story />
				</div>
			</div>
		),
	],
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(pills(canvasElement)).toHaveLength(2));
	},
};

/** With no room for two, the second is behind the number. */
export const InANarrowerChat: Story = {
	args: { links: [to("refunds", 2), to("icons", 1)], width: 300 },
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(pills(canvasElement)).toEqual(["B🧮 Refund rounding40m✋"]),
		);
		await userEvent.click(within(canvasElement).getByText("+1"));
		await waitFor(() => expect(pills(document.body)).toHaveLength(2));
	},
};

/** A session that moved to another Mac has a new ID and the same branch. */
export const AfterAMove: Story = {
	args: { links: [to("icons-before-its-move", 1)] },
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(pills(canvasElement)).toEqual(["🏔️ App icons30m🏃"]),
		);
	},
};

export const None: Story = {
	args: { links: [] },
	play: async ({ canvasElement }) => {
		expect(canvasElement.querySelector("nav")).toBeNull();
	},
};
