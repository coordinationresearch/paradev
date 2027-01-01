import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarLanesStoryContent } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarLanesStory/components/SidebarLanesStoryContent";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { FLEET_SIDEBAR_PANEL_CLASS } from "../../utils/flatShell";
import { useGoneMacsStore } from "../../utils/goneMacs";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { storyTimes } from "../../utils/recentSessions/fixtures";
import { useRowPlacesStore } from "../../utils/rowPlaces";
import { FleetPrioritySection } from "../FleetPrioritySection";
import { FleetRecentSection } from "./FleetRecentSection";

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

/** The project with a session made just now in its first folder. */
function withNewRow(
	item: DashboardSidebarProject,
	name: string,
): DashboardSidebarProject {
	const [first, ...rest] = item.children;
	if (first?.type !== "section") return item;
	const row = storyWorkspace({ id: name, projectId: item.id, name });
	const workspaces = [
		...first.section.workspaces,
		{ ...row, createdAt: new Date() },
	];
	return {
		...item,
		children: [
			{ ...first, section: { ...first.section, workspaces } },
			...rest,
		],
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
					pinnedWorkspaces={[]}
					projects={projects}
					folders={projects}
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
		useRecentSessionsStore.setState({ times: storyTimes(RECENT) });
		useRowPlacesStore.setState({ openId: null, openedAt: 0, places: [] });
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

const onGoneMac = (names: readonly string[]) =>
	PROJECTS.map((item) => ({
		...item,
		children: item.children.map((child) =>
			child.type === "section"
				? {
						...child,
						section: {
							...child.section,
							workspaces: child.section.workspaces.map((workspace) =>
								names.includes(workspace.id)
									? {
											...workspace,
											hostId: "gone-mac",
											hostType: "remote-device" as const,
											hostIsOnline: false,
										}
									: workspace,
							),
						},
					}
				: child,
		),
	}));

/** They drop once the pointer is off the list, and go back when their Mac answers. */
export const AGoneMacsRowsGoLast: Story = {
	args: { projects: onGoneMac([LABELS, PUSH]) },
	beforeEach: () => () => useGoneMacsStore.setState({ gone: new Set() }),
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(recent(canvasElement)).toEqual([LABELS, PUSH, UPLOADS]),
		);
		const section = canvasElement.querySelector("[data-fleet-recent-section]");
		await userEvent.hover(section as HTMLElement);
		useGoneMacsStore.setState({ gone: new Set(["gone-mac"]) });
		await new Promise((done) => requestAnimationFrame(done));
		await expect(recent(canvasElement)).toEqual([LABELS, PUSH, UPLOADS]);
		await userEvent.unhover(section as HTMLElement);
		await waitFor(() =>
			expect(recent(canvasElement)).toEqual([UPLOADS, LABELS, PUSH]),
		);
		useGoneMacsStore.setState({ gone: new Set() });
		await waitFor(() =>
			expect(recent(canvasElement)).toEqual([LABELS, PUSH, UPLOADS]),
		);
		useGoneMacsStore.setState({ gone: new Set(["gone-mac"]) });
		await waitFor(() =>
			expect(recent(canvasElement)).toEqual([UPLOADS, LABELS, PUSH]),
		);
	},
};

const NO_TIME = "🏃 🧪 Answered just now";
const AN_HOUR_AGO = "🏃 🧭 Answered over an hour ago";
const REPORTS_BACK = "🏃 🔗 Broken links 🟢 5m";
const FINISHED = "✅ 📚 API guide";

/** Only a working session with no time in its name counts from the user's last message. */
export const AWorkingOneShowsHowLongAgoHeWrote: Story = {
	args: {
		projects: [
			project("Docs", "#f97316", {
				"🏃 running": [NO_TIME, REPORTS_BACK, AN_HOUR_AGO],
				"✅ done": [FINISHED],
			}),
		],
	},
	beforeEach: () => {
		const at = Date.now() - 6.5 * 60_000;
		useRecentSessionsStore.setState({
			times: {
				[NO_TIME]: at,
				[REPORTS_BACK]: at - 1,
				[FINISHED]: at - 2,
				[AN_HOUR_AGO]: at - 75 * 60_000,
			},
		});
	},
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(recent(canvasElement)).toHaveLength(4));
		const parts = [
			...canvasElement.querySelectorAll("[data-fleet-recent-row]"),
		].map((row) => [
			row.querySelector("[data-fleet-stage]")?.textContent,
			row.querySelector("[data-fleet-tag]")?.textContent,
		]);
		await expect(parts).toEqual([
			["🏃", "6m"],
			["🏃", "5m"],
			["✅", undefined],
			["🏃", "1.3h"],
		]);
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

const MANY = Array.from({ length: 30 }, (_, n) => `🏃 📄 Page ${n + 1} 🟢 1m`);

export const ShowMoreListsUpTo25: Story = {
	args: { projects: [project("Docs", "#f97316", { "🏃 running": MANY })] },
	beforeEach: () => {
		useRecentSessionsStore.setState({ times: storyTimes(MANY) });
		useOpenedFoldersStore.setState({ ids: [] });
		return () => useOpenedFoldersStore.setState({ ids: [] });
	},
	play: async ({ canvasElement }) => {
		const section = within(
			await waitFor(() => {
				const found = canvasElement.querySelector<HTMLElement>(
					"[data-fleet-recent-section]",
				);
				if (!found) throw new Error("Recent isn't drawn yet");
				return found;
			}),
		);
		await expect(recent(canvasElement)).toEqual(MANY.slice(0, 5));
		await userEvent.click(
			section.getByRole("button", { name: "Show 20 more" }),
		);
		await waitFor(() =>
			expect(recent(canvasElement)).toEqual(MANY.slice(0, 25)),
		);
		await expect(useRowPlacesStore.getState().copies.recent).toHaveLength(25);
		await userEvent.click(section.getByRole("button", { name: "Show less" }));
		await waitFor(() => expect(recent(canvasElement)).toHaveLength(5));
	},
};

export const NothingWrittenYet: Story = {
	beforeEach: () => {
		useRecentSessionsStore.setState({ times: {} });
	},
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText("Docs");
		await expect(
			canvasElement.querySelector("[data-fleet-recent-section]"),
		).toBeNull();
	},
};

const FRESH = "🏃 🌱 Started by an agent 🟢 5m";

export const ANewOneShowsBeforeHeWritesToIt: Story = {
	args: {
		projects: PROJECTS.map((item, index) =>
			index === 0 ? withNewRow(item, FRESH) : item,
		),
	},
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(recent(canvasElement)).toEqual([FRESH, LABELS, PUSH, UPLOADS]),
		);
	},
};

export const OneHeWritesToGoesFirst: Story = {
	args: { activeWorkspaceId: UPLOADS },
	play: async ({ canvasElement }) => {
		// It's open, which doesn't count.
		await waitFor(() =>
			expect(recent(canvasElement)).toEqual([LABELS, PUSH, UPLOADS]),
		);
		useRecentSessionsStore.getState().remember(UPLOADS);
		await waitFor(() =>
			expect(recent(canvasElement)).toEqual([UPLOADS, LABELS, PUSH]),
		);
	},
};

/** It goes to the top, and a blue line stays where it was. */
export const OneHeWritesToLeavesALine: Story = {
	args: { activeWorkspaceId: PUSH },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(recent(canvasElement)).toHaveLength(3));
		const { enter, opened } = useRowPlacesStore.getState();
		enter("recent", PUSH);
		opened(PUSH);
		useRecentSessionsStore.getState().remember(PUSH);
		await waitFor(() =>
			expect(recent(canvasElement)).toEqual([PUSH, LABELS, UPLOADS]),
		);
		await waitFor(() =>
			expect(
				canvasElement
					.querySelector("[data-fleet-step-mark]")
					?.closest<HTMLElement>("[data-fleet-recent-row]")?.dataset
					.fleetRecentRow,
			).toBe(UPLOADS),
		);
	},
};

/** Written to under the pointer, it moves and leaves its line once the pointer goes. */
export const TheLineWaitsForThePointer: Story = {
	args: { activeWorkspaceId: PUSH },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(recent(canvasElement)).toHaveLength(3));
		const { enter, opened } = useRowPlacesStore.getState();
		enter("recent", PUSH);
		opened(PUSH);
		const mark = () => canvasElement.querySelector("[data-fleet-step-mark]");
		const section = canvasElement.querySelector("[data-fleet-recent-section]");
		await userEvent.hover(section as HTMLElement);
		useRecentSessionsStore.getState().remember(PUSH);
		await new Promise((done) => requestAnimationFrame(done));
		await expect(mark()).toBeNull();
		await userEvent.unhover(section as HTMLElement);
		await waitFor(() => expect(mark()).not.toBeNull());
	},
};

export const TheOrderHoldsUnderThePointer: Story = {
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(recent(canvasElement)).toHaveLength(3));
		const section = canvasElement.querySelector("[data-fleet-recent-section]");
		await userEvent.hover(section as HTMLElement);
		useRecentSessionsStore.getState().remember(UPLOADS);
		await new Promise((done) => requestAnimationFrame(done));
		await expect(recent(canvasElement)).toEqual([LABELS, PUSH, UPLOADS]);
		await userEvent.unhover(section as HTMLElement);
		await waitFor(() =>
			expect(recent(canvasElement)).toEqual([UPLOADS, LABELS, PUSH]),
		);
	},
};
