import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useState } from "react";
import type { HostWorkspaceItem } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import type { FleetSaid } from "shared/types/fleet-said";
import { expect, fn, userEvent, within } from "storybook/test";
import { useCardRepliesStore } from "../../utils/cardReplies";
import { useGridPinsStore } from "../../utils/gridPins";
import type { Stage } from "../../utils/queue";
import { splitTag } from "../../utils/rowName";
import { FleetGridCard } from "./FleetGridCard";

const NOW = new Date("2026-12-24T12:00:00Z").getTime();
const HOST = "studio";

/** Fleet's Macs and what their agents said last, which the main process reads in the app. */
function WithSaid({
	said,
	children,
}: {
	said: FleetSaid | null;
	children: ReactNode;
}) {
	const utils = electronTrpc.useUtils();
	useState(() => {
		utils.window.getFleetHosts.setData(undefined, {
			[HOST]: {
				name: "Studio",
				symbol: null,
				ssh: null,
				key: "Studio",
				takes: "worker",
				image: null,
			},
		});
		utils.window.getFleetSaid.setData(
			{ hostId: HOST },
			said ? { card: said } : {},
		);
	});
	return children;
}

function Card({
	name,
	stage,
	said,
	reachable = true,
	onBringUp,
	onOpen,
}: {
	name: string;
	stage: Stage;
	said: FleetSaid | null;
	reachable?: boolean;
	onBringUp: (workspaceId: string) => void;
	onOpen: () => void;
}) {
	return (
		<SidebarStoryFrame>
			<WithSaid said={said}>
				<div className="flex max-h-[300px] w-[340px] flex-col">
					<FleetGridCard
						slot={1}
						item={{
							id: "card",
							hostId: HOST,
							reachable,
							stage,
							priority: null,
							title: splitTag(name).label,
							tag: "",
							level: 0,
							score: 2,
							since: NOW - 3 * 3_600_000,
						}}
						workspace={
							{
								id: "card",
								hostId: HOST,
								name,
								projectId: null,
							} as HostWorkspaceItem
						}
						hostName="Studio"
						onBringUp={onBringUp}
						onOpen={onOpen}
						onHandle={() => () => {}}
					/>
				</div>
			</WithSaid>
		</SidebarStoryFrame>
	);
}

const said = (line: string, more: Partial<FleetSaid> = {}): FleetSaid => ({
	kind: "stop",
	at: NOW - 3 * 3_600_000,
	line,
	asked: "",
	...more,
});

const meta = {
	title: "Desktop/Fleet/FleetGridCard",
	component: Card,
	parameters: { layout: "centered" },
	beforeEach: () => {
		useCardRepliesStore.setState({ replies: {} });
		useGridPinsStore.setState({ pins: [] });
		return prepareSidebarStory();
	},
	args: { onBringUp: fn(), onOpen: fn() },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Grill: Story = {
	args: {
		name: "🧾 Invoice totals ⏳ 3h",
		stage: "grill",
		said: said("Grill: answer Q1 and Q2, or say yes to both.", {
			asks: [
				{
					n: 1,
					title: "Where to round",
					body: "Round each line, or only the total?",
					rec: "Only the total. The lines still show two decimals.",
				},
				{
					n: 2,
					title: "Old invoices",
					body: "Should invoices already sent change too?",
					rec: "No. They stay as the customer has them.",
				},
			],
		}),
	},
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText(/Round each line/)).toBeVisible();
		await userEvent.click(canvas.getByText(/Invoice totals/));
		await expect(args.onBringUp).toHaveBeenCalledWith("card");
		await expect(args.onOpen).not.toHaveBeenCalled();
	},
};

export const Quick: Story = {
	args: {
		name: "🔔 Glassy alerts ⚡ 12m",
		stage: "quick",
		said: said(
			"Quick: ship the quieter alert sound to everyone now? Say yes, or name another day.",
			{
				above:
					"The quieter sound works on all three Macs.\n• It plays at 40% of the old volume.\n• Two people tried it for a day and neither missed an alert.\n• My pick: ship it now. The old sound stays in Settings.",
			},
		),
	},
	play: async ({ canvasElement }) => {
		const reply = within(canvasElement).getByLabelText("Reply");
		await userEvent.type(reply, "Not yet{Alt>}{Enter}{/Alt}");
		await expect(reply).toHaveValue("Not yet\n");
		await userEvent.clear(reply);
	},
};

export const Review: Story = {
	args: {
		name: "🧮 Tax rounding on refunds 👀 40m",
		stage: "review",
		said: said("Review: the Verify page beside this chat, refunds first."),
	},
};

export const NothingRead: Story = {
	args: { name: "🧭 Route planner ⚡ 2m", stage: "quick", said: null },
};

export const Offline: Story = {
	args: {
		name: "🧭 Route planner ⚡ 2m",
		stage: "quick",
		reachable: false,
		said: said("Quick: keep the old map for a week?"),
	},
};
