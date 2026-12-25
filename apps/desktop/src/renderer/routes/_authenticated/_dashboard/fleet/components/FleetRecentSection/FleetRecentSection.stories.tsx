import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarLanesStoryContent } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarLanesStory/components/SidebarLanesStoryContent";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { FLEET_SIDEBAR_PANEL_CLASS } from "../../utils/flatShell";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { useRowPlacesStore } from "../../utils/rowPlaces";
import { FleetPrioritySection } from "../FleetPrioritySection";
import { FleetRecentSection, RECENT_AFTER_MS } from "./FleetRecentSection";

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
const LABELS = "🏃 📦 Shipping labels 🟢 31m";
const PUSH = "✋ 🔔 Push permission ⏳ 4h";
const UPLOADS = "👀 🖼️ Image uploads ⏳ 1h";
/** Holiday cards is marked, so only Priority lists it. */
const RECENT = [
	LABELS,
	"🚨 ✋ 🎄 Holiday cards ⏳ 8h",
	PUSH,
	"closed",
	UPLOADS,
];

function RecentStory({
	projects,
	activeWorkspaceId = null,
}: {
	projects: DashboardSidebarProject[];
	activeWorkspaceId?: string | null;
}) {
	return (
		<div
			className={cn(
				FLEET_SIDEBAR_PANEL_CLASS,
				"h-[560px] w-72 overflow-y-auto",
			)}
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
					sessionWorkspaces={[]}
					isHeld={false}
					onWorkspaceHover={() => {}}
				/>
				<FleetRecentSection
					activeWorkspaceId={activeWorkspaceId}
					pinnedWorkspaces={[]}
					projects={projects}
					sessionWorkspaces={[]}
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
	component: RecentStory,
	beforeEach: () => {
		useRecentSessionsStore.setState({ ids: RECENT });
		useRowPlacesStore.setState({ openId: null, places: [], isStep: false });
		return prepareSidebarStory();
	},
	args: { projects: PROJECTS },
} satisfies Meta<typeof RecentStory>;

export default meta;
type Story = StoryObj<typeof meta>;

const recent = (canvasElement: HTMLElement) =>
	[
		...canvasElement.querySelectorAll<HTMLElement>("[data-fleet-recent-row]"),
	].map((row) => row.dataset.fleetRecentRow);

export const LastSessionsUnderPriority: Story = {
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(recent(canvasElement)).toEqual([LABELS, PUSH, UPLOADS]),
		);
	},
};

export const FoldedShowsTheCount: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(
			await canvas.findByRole("button", { name: "Recent" }),
		);
		await canvas.findByRole("button", { name: "Recent 3" });
		await waitFor(() => expect(recent(canvasElement)).toHaveLength(0));
	},
};

export const NothingOpenedYet: Story = {
	beforeEach: () => {
		useRecentSessionsStore.setState({ ids: [] });
	},
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText("Docs");
		await expect(
			canvasElement.querySelector("[data-fleet-recent-section]"),
		).toBeNull();
	},
};

export const ASessionLeftOpenGoesFirst: Story = {
	args: { activeWorkspaceId: UPLOADS },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(recent(canvasElement)[0]).toBe(LABELS));
		await waitFor(
			() => expect(recent(canvasElement)).toEqual([UPLOADS, LABELS, PUSH]),
			{ timeout: RECENT_AFTER_MS + 2000 },
		);
	},
};

export const SteppingThroughHoldsTheOrder: Story = {
	args: { activeWorkspaceId: UPLOADS },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(recent(canvasElement)).toHaveLength(3));
		useRowPlacesStore.getState().enter("recent", UPLOADS, true);
		await waitFor(() =>
			expect(useRowPlacesStore.getState().copies.recent).toEqual([
				LABELS,
				PUSH,
				UPLOADS,
			]),
		);
		useRecentSessionsStore.getState().remember(UPLOADS);
		await new Promise((done) => requestAnimationFrame(done));
		await expect(recent(canvasElement)).toEqual([LABELS, PUSH, UPLOADS]);
		const section = canvasElement.querySelector("[data-fleet-recent-section]");
		await userEvent.hover(section as HTMLElement);
		await expect(recent(canvasElement)).toEqual([LABELS, PUSH, UPLOADS]);
		await userEvent.unhover(section as HTMLElement);
		useRowPlacesStore.setState({ places: [] });
		await waitFor(() =>
			expect(recent(canvasElement)).toEqual([UPLOADS, LABELS, PUSH]),
		);
	},
};
