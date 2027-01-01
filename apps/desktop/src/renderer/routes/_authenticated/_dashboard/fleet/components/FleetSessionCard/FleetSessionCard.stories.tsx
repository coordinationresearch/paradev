import type { Meta, StoryObj } from "@storybook/react-vite";
import { freezeTime } from "renderer/lib/storybook/freezeTime";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import type { DashboardSidebarWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import type { FleetPagePicture } from "shared/types/fleet-pages";
import type { FleetSaid } from "shared/types/fleet-said";
import { expect, waitFor, within } from "storybook/test";
import { fleetCardClass } from "../../utils/fleetCardClass";
import type { Stage } from "../../utils/queue";
import { FleetPagePictures } from "../FleetPagePictures";
import { FleetSessionCard } from "./FleetSessionCard";

const NOW = new Date("2026-12-24T12:00:00Z");
const ago = (minutes: number) => NOW.getTime() - minutes * 60_000;

const picture = (ground: string, ink: string) =>
	`data:image/svg+xml,${encodeURIComponent(
		`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="${ground}"/><path d="M24 40h150M24 70h270M24 100h220M24 130h250" stroke="${ink}" stroke-width="10"/></svg>`,
	)}`;
const PAIR = [
	{ src: picture("#f4f4f4", "#b5b5b5"), label: "Before" as const },
	{ src: picture("#1c1c1c", "#8a8a8a"), label: "After" as const },
];
const RECAP =
	"What this session is for: you asked for dark billing pages.\nEvery billing page is dark now, and the chart reads at a glance.";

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
	pictures = [],
}: {
	name: string;
	stage: Stage;
	said: FleetSaid | null;
	workspace?: Partial<DashboardSidebarWorkspace>;
	isChoosing?: boolean;
	pictures?: readonly FleetPagePicture[];
}) {
	const shown = storyWorkspace({ id: "card", name, ...workspace });
	return (
		<SidebarStoryFrame
			sessionChildren={[{ type: "workspace", workspace: shown }]}
			agentStatuses={isChoosing ? { card: "permission" } : {}}
		>
			<div
				data-shot="card"
				className={`rounded-md border bg-popover text-popover-foreground shadow-md ${fleetCardClass(true, said)}`}
			>
				<FleetSessionCard
					workspace={shown}
					stage={stage}
					said={said}
					pictures={<FleetPagePictures pictures={pictures} />}
				/>
			</div>
		</SidebarStoryFrame>
	);
}

const meta = {
	component: Card,
	beforeEach: prepareSidebarStory,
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
					n: 3,
					title: "Refunds",
					body: "Does a partial refund round the same way?",
					rec: "Yes, with the same helper.",
				},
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
			],
		}),
	},
	play: async ({ canvasElement }) => {
		const card = within(canvasElement);
		await expect(card.getByText("Where to round")).toBeVisible();
		await expect(
			card.getAllByRole("listitem").map((item) => item.textContent?.[0]),
		).toEqual(["1", "2", "3"]);
		await expect(card.queryByRole("button")).toBeNull();
		await expect(card.queryByRole("textbox")).toBeNull();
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

export const Review: Story = {
	args: {
		name: "🎨 Dark mode ⏳ 31m",
		stage: "review",
		said: said(
			'Review: the page "Dark mode: verify" in the sidebar, for the contrast on the chart.',
			31,
			{ above: RECAP, unverified: "the printed invoice, needs a printer." },
		),
		pictures: PAIR,
		workspace: {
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

/** A page with one picture, or none that is private and on this Mac. */
export const ReviewWithOnePicture: Story = {
	args: {
		...Review.args,
		workspace: {},
		pictures: [{ ...PAIR[1], label: "" }],
	},
};

export const ReviewWithoutPictures: Story = {
	args: { ...Review.args, workspace: {}, pictures: [] },
};

export const Running: Story = {
	beforeEach: () => freezeTime(new Date(2026, 11, 30, 0, 10)),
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
		await expect(canvas.getByText("Done in ~50m")).toBeVisible();
	},
};

export const RunningLate: Story = {
	beforeEach: () => freezeTime(new Date(2026, 11, 30, 7, 10)),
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
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByText("Nothing left for you."),
		).toBeVisible();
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

export const WaitingOnAChoice: Story = {
	args: { ...Quick.args, isChoosing: true },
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
