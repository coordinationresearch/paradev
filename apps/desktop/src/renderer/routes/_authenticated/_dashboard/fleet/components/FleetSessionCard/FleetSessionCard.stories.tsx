import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useRef, useState } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import type { DashboardSidebarWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import type { FleetSaid } from "shared/types/fleet-said";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { useCardKeys } from "../../hooks/useCardKeys";
import { useCardRepliesStore } from "../../utils/cardReplies";
import { fleetCardClass } from "../../utils/fleetCardClass";
import { useMacLoadsStore } from "../../utils/macLoads";
import type { Stage } from "../../utils/queue";
import { useWorkspaceTypes } from "../../utils/typeMark";
import { FleetSessionCard } from "./FleetSessionCard";

const NOW = new Date("2026-12-24T12:00:00Z");
const ago = (minutes: number) => NOW.getTime() - minutes * 60_000;

const HOST = storyWorkspace({ id: "card", name: "card" }).hostId;
const DESKTOP = `data:image/svg+xml,${encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M1 3h14v8H1zM6 12h4v2H6z"/></svg>',
)}`;

/** Fleet's Mac list, which the main process reads in the app. */
function WithMacs({ children }: { children: ReactNode }) {
	const utils = electronTrpc.useUtils();
	useState(() =>
		utils.window.getFleetHosts.setData(undefined, {
			[HOST]: {
				name: "Studio",
				symbol: null,
				ssh: null,
				key: "Studio",
				takes: "worker",
				image: DESKTOP,
			},
		}),
	);
	return children;
}

function said(
	line: string,
	minutes: number,
	more: Partial<FleetSaid> = {},
): FleetSaid {
	return { kind: "stop", at: ago(minutes), line, asked: "", ...more };
}

function Card({
	name,
	stage,
	said,
	workspace,
	isChoosing = false,
	onOpen,
	onArchive,
	onHold = () => {},
	onClose = () => {},
}: {
	name: string;
	stage: Stage;
	said: FleetSaid | null;
	workspace?: Partial<DashboardSidebarWorkspace>;
	isChoosing?: boolean;
	onOpen?: () => void;
	onArchive?: () => void;
	onHold?: (isHeld: boolean) => void;
	onClose?: () => void;
}) {
	const shown = storyWorkspace({
		id: "card",
		name,
		branch: "tax-rounding",
		createdAt: new Date(ago(60 * 26)),
		...workspace,
	});
	const cardRef = useRef<HTMLDivElement>(null);
	const hasKeys = useCardKeys({ cardRef, row: null, openId: "card", onClose });
	return (
		<SidebarStoryFrame
			sessionChildren={[{ type: "workspace", workspace: shown }]}
			agentStatuses={isChoosing ? { card: "permission" } : {}}
		>
			<div
				ref={cardRef}
				data-shot="card"
				data-keys={hasKeys ? "on" : undefined}
				className={`group/card rounded-md border bg-popover text-popover-foreground shadow-md ${fleetCardClass(true, said)}`}
			>
				<WithMacs>
					<FleetSessionCard
						workspace={shown}
						stage={stage}
						said={said}
						now={NOW}
						onOpen={onOpen}
						onArchive={onArchive}
						onHold={onHold}
						onClose={onClose}
					/>
				</WithMacs>
			</div>
		</SidebarStoryFrame>
	);
}

const meta = {
	component: Card,
	beforeEach: () => {
		const cleanUp = prepareSidebarStory();
		useCardRepliesStore.setState({ replies: {} });
		useMacLoadsStore
			.getState()
			.setLoads([{ hostId: HOST, perCore: 1.4, level: "busy" }]);
		useWorkspaceTypes
			.getState()
			.setTypes([{ id: "card", hostId: HOST, type: "feature" }]);
		return () => {
			useWorkspaceTypes.getState().setTypes([]);
			useMacLoadsStore.getState().setLoads([]);
			cleanUp();
		};
	},
	args: { onOpen: fn(), onArchive: fn(), onHold: fn(), onClose: fn() },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Grill: Story = {
	args: {
		name: "🧾 Invoice totals ⏳ 3h",
		stage: "grill",
		said: said("Grill: answer Q1 to Q3, or say yes to all.", 180, {
			asks: [
				{
					n: 1,
					title: "Where to round",
					body: "Round each line, or only the total? Rounding each line can leave the total a cent off the bank's.",
					rec: "Only the total. The lines still show two decimals.",
				},
				{
					n: 2,
					title: "Old invoices",
					body: "Should invoices already sent change too?",
					rec: "No. They stay as the customer has them.",
				},
				{
					n: 3,
					title: "Refunds",
					body: "Does a partial refund round the same way?",
					rec: "Yes, with the same helper.",
				},
			],
		}),
	},
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("3 questions")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "Yes to all" }));
		await expect(canvas.getByText(/Sending “Yes”/)).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "Undo" }));
		const reply = canvas.getByRole("textbox", { name: "Reply" });
		await userEvent.type(reply, "2 yes");
		await expect(args.onHold).toHaveBeenLastCalledWith(true);
		await userEvent.clear(reply);
		reply.blur();
		await expect(args.onHold).toHaveBeenLastCalledWith(false);
	},
};

export const Quick: Story = {
	args: {
		name: "💳 Card retries ⏳ 4m",
		stage: "quick",
		said: said(
			"Quick: should a declined card retry after 1 day instead of 3? Say yes, or give me a number.",
			4,
		),
	},
};

export const QuickWithoutAYes: Story = {
	args: {
		name: "🔔 Push permission ⏳ 1h",
		stage: "quick",
		said: said(
			'Quick: ask for push at sign-up, or after the first order? Say "sign-up" or "order".',
			60,
		),
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.queryByRole("button", { name: "Yes" })).toBeNull();
		await expect(canvas.getByRole("textbox")).toBeVisible();
	},
};

export const Review: Story = {
	args: {
		name: "🎨 Dark mode ⏳ 31m",
		stage: "review",
		said: said(
			'Review: the page "Dark mode: verify" in the sidebar, for the contrast on the chart.',
			31,
			{ unverified: "the printed invoice, needs a printer." },
		),
		workspace: {
			hostIsOnline: true,
			pullRequest: {
				url: "https://github.com/acme/shop/pull/128",
				number: 128,
				title: "Dark mode for the billing pages",
				state: "open",
				reviewDecision: "pending",
				checksStatus: "failure",
				checks: [
					{ name: "test", status: "failure", url: null },
					{ name: "lint", status: "success", url: null },
				],
			},
		},
	},
};

export const Running: Story = {
	args: {
		name: "🔁 Webhook retries 🟢 40m · done ~1:00",
		stage: "running",
		said: said(
			"The retry tests pass. Next I'm checking the refund path, which uses the old helper.",
			2,
			{ kind: "submit", asked: "still going?" },
		),
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("done ~1:00")).toBeVisible();
		await expect(canvas.queryByRole("textbox")).toBeNull();
	},
};

export const RunningLate: Story = {
	args: {
		name: "✉️ New message 🔴 1.5h late · done ~8:00",
		stage: "running",
		said: said("Waiting on the build machine.", 12, {
			kind: "submit",
			asked: "use the new composer on both screens",
		}),
	},
};

export const Done: Story = {
	args: {
		name: "🐛 Crash on launch",
		stage: "done",
		said: said("Done: the crash is fixed in 2.4.1, which is live.", 180),
		workspace: {
			pullRequest: {
				url: "https://github.com/acme/shop/pull/131",
				number: 131,
				title: "Read the settings file only once it exists",
				state: "merged",
				reviewDecision: "approved",
				checksStatus: "success",
				checks: [],
			},
		},
	},
	play: async ({ canvasElement, args }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Archive" }),
		);
		await expect(args.onArchive).toHaveBeenCalledOnce();
	},
};

export const Stopped: Story = {
	args: {
		name: "📦 Shipping labels",
		stage: "running",
		said: said("", 95, { kind: "failed", asked: "print two to a page" }),
	},
};

/** Its Mac has said nothing yet, or can't be read. */
export const NothingRead: Story = {
	args: { name: "🌍 Tax by country ⏳ 25m", stage: "grill", said: null },
};

export const MacNotAnswering: Story = {
	args: {
		...Quick.args,
		workspace: { hostType: "remote-device", hostIsOnline: false },
	},
};

/** The fill runs out before it reaches Undo, which keeps a ground of its own. */
export const CountingDown: Story = {
	args: Quick.args,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByRole("button", { name: "Yes" }));
		const undo = canvas.getByRole("button", { name: "Undo" });
		const fill = canvasElement.querySelector(".fleet-card-countdown");
		await expect(
			(fill?.parentElement?.getBoundingClientRect().right ?? Infinity) <
				undo.getBoundingClientRect().left,
		).toBe(true);
		await userEvent.click(undo);
		await expect(canvas.getByRole("button", { name: "Yes" })).toBeVisible();
	},
};

export const Sent: Story = {
	args: Quick.args,
	play: async ({ args, canvasElement }) => {
		useCardRepliesStore.setState({
			replies: {
				card: {
					draft: "",
					draftAt: 0,
					status: "sent",
					sending: "Yes",
					since: 0,
					at: args.said?.at ?? 0,
				},
			},
		});
		await expect(
			await within(canvasElement).findByText("Sent “Yes”"),
		).toBeVisible();
	},
};

export const WaitingOnAChoice: Story = {
	args: { ...Quick.args, isChoosing: true },
};

/** The user typed an answer, left, and the session has asked something else since. */
export const DraftFromBefore: Story = {
	args: Quick.args,
	play: async ({ canvasElement }) => {
		useCardRepliesStore.getState().write("card", 1, "only the total");
		await expect(
			await within(canvasElement).findByText(/before its newest reply/),
		).toBeVisible();
	},
};

export const LongGrill: Story = {
	args: {
		name: "🧭 Billing roadmap ⏳ 1d",
		stage: "grill",
		said: said("Grill: answer Q1 to Q8, or say yes.", 1500, {
			asks: Array.from({ length: 8 }, (_, index) => ({
				n: index + 1,
				title: `Slice ${index + 1}`,
				body: "The old table keeps one row per payment and the new one keeps two. ".repeat(
					5,
				),
				rec: "Yes. The move runs at night, and the old rows stay for 30 days. ".repeat(
					3,
				),
			})),
		}),
	},
	play: async ({ canvasElement }) => {
		const card = canvasElement.querySelector("[data-fleet-card]");
		await waitFor(() => expect(card?.clientHeight).toBeLessThan(640));
	},
};

/** The mouse on the card gives it the keyboard, and typing elsewhere takes it back. */
export const Keys: Story = {
	args: { ...Quick.args },
	render: (args) => (
		<>
			<textarea aria-label="Terminal" />
			<Card {...args} />
		</>
	),
};
