import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { useState } from "react";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarLanesStoryContent } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarLanesStory/components/SidebarLanesStoryContent";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import type {
	DashboardSidebarProject,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { FLEET_SIDEBAR_PANEL_CLASS } from "../../utils/flatShell";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { FleetPrioritySection } from "./FleetPrioritySection";

const DATE = new Date("2026-12-01T09:00:00.000Z");

function project(
	name: string,
	color: string,
	folders: Record<string, string[]>,
): DashboardSidebarProject {
	return {
		id: name,
		name,
		githubOwner: "acme",
		githubRepoName: name,
		iconUrl: null,
		color,
		createdAt: DATE,
		updatedAt: DATE,
		isCollapsed: false,
		groupId: null,
		children: Object.entries(folders).map(([folder, rows], index) => ({
			type: "section",
			section: {
				id: `${name}-${folder}`,
				projectId: name,
				name: folder,
				createdAt: DATE,
				isCollapsed: false,
				tabOrder: index,
				color: null,
				workspaces: rows.map((row) =>
					storyWorkspace({ id: row, projectId: name, name: row }),
				),
			},
		})),
	};
}

const RUNNING = [
	"🏃 🧾 Invoice totals 🟢 12m",
	"🏃 🔁 Webhook retries 🟢 20m",
	"🏃 🧮 Tax rounding 🟢 25m",
	"🏃 📦 Shipping labels 🟢 31m",
	"🏃 🔎 Search filters 🟢 40m",
];
const PROJECTS = [
	project("Billing", "#3b82f6", {
		"📌 pinned": ["⭐ 🏃 🧭 Invoices move 🟢 8m"],
		"✋ quick": ["✋ 💳 Card retries ⏳ 2h"],
		"🏃 running": RUNNING,
	}),
	project("Docs", "#f97316", {
		"👀 review": ["👀 🖼️ Image uploads ⏳ 1h"],
		"🏃 running": RUNNING.map((row) => `${row} · done ~7:00`),
	}),
	project("Mobile", "#22c55e", {
		"📌 pinned": ["🚨 ✋ 🎄 Holiday cards ⏳ 8h", "⭐ 🔥 🤝 Invites ⏳ 3h"],
		"✋ quick": ["✋ 🔔 Push permission ⏳ 4h"],
	}),
];
const URGENT = "🚨 ✋ 🎄 Holiday cards ⏳ 8h";
const UNMARKED = "✋ 🔔 Push permission ⏳ 4h";

function PriorityStory({
	projects,
	sessions = [],
	activeWorkspaceId = null,
	width = 288,
	isHeld = false,
}: {
	projects: DashboardSidebarProject[];
	sessions?: DashboardSidebarWorkspace[];
	activeWorkspaceId?: string | null;
	width?: number;
	isHeld?: boolean;
}) {
	return (
		<div
			className={cn(FLEET_SIDEBAR_PANEL_CLASS, "h-[420px] overflow-y-auto")}
			style={{ width }}
			data-testid="scroller"
			data-workspace-selection-surface
		>
			<SidebarStoryFrame
				projects={projects}
				activeWorkspaceId={activeWorkspaceId}
			>
				<FleetPrioritySection
					pinnedWorkspaces={[]}
					projects={projects}
					folders={projects}
					sessionWorkspaces={sessions}
					isHeld={isHeld}
					onWorkspaceHover={() => {}}
				/>
				<SidebarLanesStoryContent
					isCollapsed={false}
					orderedGroups={projects}
					displayedGroups={projects}
					displayedHiddenProjects={[]}
					displayedPinnedWorkspaces={[]}
					displayedSessionWorkspaces={[]}
					sessionChildren={[]}
					workspaceShortcutLabels={new Map()}
					sortMode="manual"
					hostFilter="all"
					projectFilterQuery=""
					isFilterActive={false}
					hasNoMatches={false}
					isProjectDragDisabled={false}
					onSortModeChange={() => {}}
					onHostFilterChange={() => {}}
					onProjectFilterQueryChange={() => {}}
					onShowHiddenProject={() => {}}
					onWorkspaceHover={() => {}}
					onToggleProjectCollapsed={() => {}}
					onDeleteSection={() => {}}
					onRenameSection={() => {}}
					onToggleSectionCollapsed={() => {}}
				/>
			</SidebarStoryFrame>
		</div>
	);
}

const meta = {
	component: PriorityStory,
	beforeEach: () => {
		useOpenedFoldersStore.setState({ ids: [] });
		return prepareSidebarStory();
	},
	args: { projects: PROJECTS },
} satisfies Meta<typeof PriorityStory>;

export default meta;
type Story = StoryObj<typeof meta>;

const scrollerOf = (canvasElement: HTMLElement) =>
	within(canvasElement).getByTestId("scroller");
const copies = (canvasElement: HTMLElement) => [
	...canvasElement.querySelectorAll<HTMLElement>("[data-fleet-priority-row]"),
];
const partOf = (row: HTMLElement | undefined, part: string) => {
	const element = row?.querySelector<HTMLElement>(`[data-fleet-${part}]`);
	if (!element) throw new Error(`No ${part} in the row`);
	return element;
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 600));
const showRunning = async (canvasElement: HTMLElement, count: number) =>
	userEvent.click(
		await within(canvasElement).findByRole("button", {
			name: `Show ${count} running`,
		}),
	);

export const MarkedSessionsAboveTheProjects: Story = {
	play: async ({ canvasElement }) => {
		await showRunning(canvasElement, 1);
		await waitFor(() =>
			expect(
				copies(canvasElement).map((row) => row.dataset.fleetPriorityRow),
			).toEqual([
				URGENT,
				"⭐ 🔥 🤝 Invites ⏳ 3h",
				"⭐ 🏃 🧭 Invoices move 🟢 8m",
			]),
		);
		await expect(
			within(canvasElement).getAllByText(/Holiday cards/).length,
		).toBeGreaterThan(1);
		const [urgent] = copies(canvasElement);
		await expect(
			within(partOf(urgent, "mark")).getByLabelText("Urgent"),
		).toBeVisible();
		await expect(partOf(urgent, "stage")).toHaveTextContent("✋");
		await expect(
			within(urgent as HTMLElement).getByText(/^🎄 Holiday cards$/),
		).toBeVisible();
		await expect(partOf(urgent, "tag")).toHaveTextContent("8h");
		const left = (part: string) =>
			copies(canvasElement).map(
				(row) => partOf(row, part).getBoundingClientRect().left,
			);
		await expect(new Set(left("stage")).size).toBe(1);
		await expect(new Set(left("mark")).size).toBe(1);
		for (const row of copies(canvasElement))
			await expect(row.getBoundingClientRect().height).toBe(22);
		const timeEnds = [
			...canvasElement.querySelectorAll("[data-fleet-row] [data-fleet-tag]"),
		].map((time) => Math.round(time.getBoundingClientRect().right));
		await expect(new Set(timeEnds).size).toBe(1);
	},
};

const LONG = project("Customer dashboards and reports", "#a855f7", {
	"📌 pinned": [
		"🚨 ✋ 🎄 Holiday cards for every customer in the list ⏳ 12h",
		"⭐ 🔍 🤝 Invites 🟢 25m · done ~7:00",
		"⭐ 👀 🧾 Invoices ⏳ 6h",
		"⭐ ✅ 🔁 Webhooks ⏳ 20m",
		"⭐ 🧮 No stage yet",
	],
	"🕒 scheduled": ["⭐ 🎛️ Delivery"],
});

export const NarrowestWidth: Story = {
	args: {
		projects: [LONG],
		sessions: [
			storyWorkspace({
				id: "loose",
				projectId: null,
				name: "⭐ 🏃 🧭 Loose session 🔴 8m late",
			}),
		],
		width: 225,
	},
	play: async ({ canvasElement }) => {
		await showRunning(canvasElement, 2);
		await waitFor(() => expect(copies(canvasElement)).toHaveLength(7));
		await expect(canvasElement).not.toHaveTextContent("done ~");
		for (const row of copies(canvasElement)) {
			const { right } = row.getBoundingClientRect();
			for (const tag of row.querySelectorAll("[data-fleet-tag]"))
				await expect(tag.getBoundingClientRect().right).toBeLessThanOrEqual(
					right,
				);
			await expect(row.getBoundingClientRect().height).toBe(22);
			await expect(
				partOf(row, "mark").getBoundingClientRect().right,
			).toBeLessThan(partOf(row, "row-name").getBoundingClientRect().left);
		}
		const loose = copies(canvasElement).find(
			(row) => row.dataset.fleetPriorityRow === "loose",
		);
		await expect(partOf(loose, "stage")).toHaveTextContent("🏃");
		await expect(
			copies(canvasElement).map(
				(row) => row.querySelector("[data-fleet-stage]")?.textContent ?? "",
			),
		).toEqual(["✋", "🔍", "👀", "✅", "🏃", "🕒", ""]);
		const name = within(
			within(canvasElement).getByRole("button", { name: "Priority" }),
		).getByText("Priority");
		const shown = name.getBoundingClientRect().width;
		name.style.flexShrink = "0";
		await expect(shown).toBe(name.getBoundingClientRect().width);
		name.style.flexShrink = "";
	},
};

export const RowsHoldTheirPlacesUnderThePointer: Story = {
	args: { isHeld: true },
	render: function Render(args) {
		const [stage, setStage] = useState("👀");
		return (
			<>
				<button type="button" onClick={() => setStage("✋")}>
					Move
				</button>
				<button type="button" onClick={() => setStage("🏃")}>
					Run
				</button>
				<PriorityStory
					{...args}
					projects={[
						project("Docs", "#f97316", { "📌 pinned": ["⭐ 🔥 🤝 Invites"] }),
						{
							...project("Billing", "#3b82f6", {}),
							children: [
								{
									type: "workspace",
									workspace: storyWorkspace({
										id: "invoices",
										projectId: "Billing",
										name: `⭐ ${stage} 🧭 Invoices`,
									}),
								},
							],
						},
					]}
				/>
			</>
		);
	},
	play: async ({ canvasElement }) => {
		const ids = () =>
			copies(canvasElement).map((row) => row.dataset.fleetPriorityRow);
		await waitFor(() => expect(ids()).toEqual(["⭐ 🔥 🤝 Invites", "invoices"]));
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Move" }),
		);
		await waitFor(() =>
			expect(partOf(copies(canvasElement)[1], "stage")).toHaveTextContent("✋"),
		);
		await expect(ids()).toEqual(["⭐ 🔥 🤝 Invites", "invoices"]);
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Run" }),
		);
		await waitFor(() =>
			expect(partOf(copies(canvasElement)[1], "stage")).toHaveTextContent("🏃"),
		);
		await expect(ids()).toEqual(["⭐ 🔥 🤝 Invites", "invoices"]);
	},
};

export const CountsShowOpenAndFolded: Story = {
	play: async ({ canvasElement }) => {
		const header = await within(canvasElement).findByRole("button", {
			name: "Priority",
		});
		await expect(header).toHaveTextContent("Priority✋1🔥1🏃1");
		await expect(header).toHaveAttribute("aria-expanded", "true");
		await userEvent.click(header);
		await waitFor(() => expect(copies(canvasElement)).toHaveLength(0));
		await expect(header).toHaveAttribute("aria-expanded", "false");
		await expect(header).toHaveTextContent("Priority✋1🔥1🏃1");
	},
};

const DEMO = "🚨 🏃 🎬 Demo recording 🟢 5m";
const INVOICES = "⭐ 🏃 🧭 Invoices move 🟢 8m";
const INVITES = "⭐ 🔥 🤝 Invites ⏳ 3h";
const WITH_DEMO = [
	...PROJECTS,
	project("Video", "#a855f7", { "📌 pinned": [DEMO] }),
];

export const RunningSessionsStartFolded: Story = {
	args: { projects: WITH_DEMO, isHeld: true },
	play: async ({ canvasElement }) => {
		const ids = () =>
			copies(canvasElement).map((row) => row.dataset.fleetPriorityRow);
		await waitFor(() => expect(ids()).toEqual([URGENT, INVITES]));
		await expect(
			within(canvasElement).getByRole("button", { name: "Priority" }),
		).toHaveTextContent("Priority✋1🔥1🏃2");
		await showRunning(canvasElement, 2);
		await waitFor(() => expect(ids()).toEqual([URGENT, DEMO, INVITES, INVOICES]));
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Hide running" }),
		);
		await waitFor(() => expect(ids()).toEqual([URGENT, INVITES]));
		await within(canvasElement).findByRole("button", {
			name: "Show 2 running",
		});
	},
};

/** The running one and the last two of twelve. */
export const PastTenIsBehindShowMore: Story = {
	args: {
		projects: [
			project("Video", "#a855f7", {
				"📌 pinned": [
					DEMO,
					...Array.from(
						{ length: 12 },
						(_, at) => `⭐ ✋ 📚 Guide ${at + 1} ⏳ ${at + 1}h`,
					),
				],
			}),
		],
	},
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(copies(canvasElement)).toHaveLength(10));
		const section = canvasElement.querySelector<HTMLElement>(
			"[data-fleet-priority-section]",
		);
		if (!section) throw new Error("Priority isn't drawn");
		const priority = within(section);
		await userEvent.click(
			await priority.findByRole("button", { name: "Show 3 more" }),
		);
		await waitFor(() => expect(copies(canvasElement)).toHaveLength(13));
		await userEvent.click(
			await priority.findByRole("button", { name: "Show less" }),
		);
		await waitFor(() => expect(copies(canvasElement)).toHaveLength(10));
	},
};

export const OnlyRunningSessionsMarked: Story = {
	args: { projects: [project("Video", "#a855f7", { "📌 pinned": [DEMO] })] },
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByRole("button", {
			name: "Show 1 running",
		});
		await expect(copies(canvasElement)).toHaveLength(0);
	},
};

/** Its row never folds, so there is nothing to show or hide. */
export const OnlyTheOpenSessionRuns: Story = {
	args: { ...OnlyRunningSessionsMarked.args, activeWorkspaceId: DEMO },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(copies(canvasElement)).toHaveLength(1));
		useOpenedFoldersStore.setState({ ids: ["fleet-priority-running"] });
		await settle();
		await expect(copies(canvasElement)).toHaveLength(1);
		await expect(
			within(canvasElement).queryByRole("button", { name: /running$/ }),
		).toBeNull();
	},
};

/** Opening one running session after another under the pointer shows only the open one. */
export const RunningSessionsOpenedInTurn: Story = {
	args: { projects: WITH_DEMO, isHeld: true, activeWorkspaceId: DEMO },
	play: async ({ canvasElement }) => {
		const ids = () =>
			copies(canvasElement).map((row) => row.dataset.fleetPriorityRow);
		await waitFor(() => expect(ids()).toEqual([URGENT, DEMO, INVITES]));
		const invoices = canvasElement.querySelector(
			`[data-fleet-row="${INVOICES}"] [data-fleet-row-name]`,
		);
		if (!invoices) throw new Error("No invoices row");
		await userEvent.click(invoices);
		await waitFor(() => expect(ids()).toEqual([URGENT, INVITES, INVOICES]));
		await within(canvasElement).findByRole("button", {
			name: "Show 1 running",
		});
	},
};

export const NothingMarked: Story = {
	args: {
		projects: [project("Docs", "#f97316", { "🏃 running": RUNNING })],
	},
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText("Docs");
		await expect(
			canvasElement.querySelector("[data-fleet-priority-section]"),
		).toBeNull();
	},
};

export const OpeningAMarkedSessionStaysAtTheTop: Story = {
	args: { activeWorkspaceId: URGENT },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(copies(canvasElement)).toHaveLength(2));
		await settle();
		await expect(scrollerOf(canvasElement).scrollTop).toBe(0);
	},
};

export const OpeningAnUnmarkedSessionScrollsToIt: Story = {
	args: { activeWorkspaceId: UNMARKED },
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(scrollerOf(canvasElement).scrollTop).toBeGreaterThan(0),
		);
	},
};
