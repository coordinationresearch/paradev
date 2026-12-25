import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarLanesStoryContent } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarLanesStory/components/SidebarLanesStoryContent";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { FLEET_SIDEBAR_PANEL_CLASS } from "../../utils/flatShell";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { FleetPrioritySection } from "../FleetPrioritySection";
import { FleetRecentSection } from "../FleetRecentSection";

const DATE = new Date("2026-12-01T09:00:00.000Z");

function project(
	name: string,
	color: string,
	folders: Record<string, string[]>,
	isCollapsed = false,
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
		isCollapsed,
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

const UPLOADS = "👀 🖼️ Image uploads ⏳ 12m";
const WEBHOOKS = "🏃 🔁 Webhook retries 🟢 20m";

// The site sets this beside Pipeline under "Five agents are waiting on you": 2 Quick, 1 Grill, 2 Review, the oldest 38m.
const PROJECTS = [
	project("Billing service", "#3b82f6", {
		"✋ quick": ["✋ 🧾 Invoice totals ⏳ 8m"],
		"🔥 grill": ["🔥 🌍 Tax by country ⏳ 25m"],
		"🏃 running": ["🏃 🧮 Rounding errors 🟢 8m", WEBHOOKS],
	}),
	project("Mobile app", "#22c55e", {
		"✋ quick": ["🚨 ✋ 🔔 Push permission ⏳ 38m"],
		"👀 review": ["⭐ 👀 🎨 Dark mode ⏳ 31m", UPLOADS],
		"✅ done": ["✅ 🐛 Crash on launch"],
		"🏃 running": ["🏃 🔎 Search filters 🟢 40m"],
	}),
	project(
		"Documentation",
		"#f97316",
		{
			"✅ done": ["✅ 📚 API guide"],
			"🏃 running": ["🏃 🔗 Broken links 🟢 5m"],
		},
		true,
	),
	project(
		"Design system",
		"#a855f7",
		{
			"🔍 peek": ["🔍 🔤 Type scale 🟢 20m"],
			"🏃 running": ["🏃 🧩 Icon set 🟢 12m"],
			"💤 later": ["💤 🎛️ Form fields"],
		},
		true,
	),
];

function FleetSidebarStory({
	projects,
	activeWorkspaceId,
}: {
	projects: DashboardSidebarProject[];
	activeWorkspaceId: string;
}) {
	return (
		<div
			className={cn(FLEET_SIDEBAR_PANEL_CLASS, "w-80 py-2")}
			data-testid="fleet-sidebar"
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
	component: FleetSidebarStory,
	beforeEach: () => {
		useRecentSessionsStore.setState({ ids: [WEBHOOKS, UPLOADS] });
		useOpenedFoldersStore.setState({ ids: [] });
		return prepareSidebarStory();
	},
	args: { projects: PROJECTS, activeWorkspaceId: WEBHOOKS },
} satisfies Meta<typeof FleetSidebarStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The picture on the fork's front page. */
export const WholeSidebar: Story = {};
