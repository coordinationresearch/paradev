import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { type ReactNode, useState } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarLanesStoryContent } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarLanesStory/components/SidebarLanesStoryContent";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { FLEET_SIDEBAR_PANEL_CLASS } from "../../utils/flatShell";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { storyTimes } from "../../utils/recentSessions/fixtures";
import { useRowPlacesStore } from "../../utils/rowPlaces";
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

const UPLOADS = "🖼️ Image uploads ⏳ 12m";
const WEBHOOKS = "🔁 Webhook retries 🟢 20m";

// The site sets this beside Pipeline under "Five agents are waiting on you": 2 Quick, 1 Grill, 2 Review, the oldest 38m.
const PROJECTS = [
	project("Billing service", "#3b82f6", {
		"✋ quick": ["🧾 Invoice totals ⏳ 8m"],
		"🔥 grill": ["🌍 Tax by country ⏳ 25m"],
		"🏃 running": ["🧮 Rounding errors 🟢 8m · done ~7:00", WEBHOOKS],
	}),
	project("Mobile app", "#22c55e", {
		"✋ quick": ["🚨 🔔 Push permission ⏳ 38m"],
		"👀 review": ["⭐ 🎨 Dark mode ⏳ 31m", UPLOADS],
		"✅ done": ["🐛 Crash on launch"],
		"🏃 running": ["🔎 Search filters 🟢 40m"],
	}),
	project(
		"Documentation",
		"#f97316",
		{
			"✅ done": ["📚 API guide"],
			"🏃 running": ["🔗 Broken links 🟢 5m"],
		},
		true,
	),
	project(
		"Design system",
		"#a855f7",
		{
			"🔍 peek": ["🔤 Type scale 🟢 20m"],
			"🏃 running": ["🧩 Icon set 🟢 12m"],
			"💤 later": ["🎛️ Form fields"],
		},
		true,
	),
];

const onToggleProjectCollapsed = fn();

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
					onToggleProjectCollapsed={onToggleProjectCollapsed}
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
		useRecentSessionsStore.setState({ times: storyTimes([WEBHOOKS, UPLOADS]) });
		useOpenedFoldersStore.setState({ ids: [] });
		useRowPlacesStore.setState({ openId: null, places: [] });
		return prepareSidebarStory();
	},
	args: { projects: PROJECTS, activeWorkspaceId: WEBHOOKS },
} satisfies Meta<typeof FleetSidebarStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The picture on the fork's front page. */
export const WholeSidebar: Story = {
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByText("🧮 Rounding errors"),
		).toBeVisible();
		await expect(canvasElement).not.toHaveTextContent("done ~");
	},
};

/** Every project ends in its stage counts, in the rows' times' column. A count opens a closed project and never closes an open one. */
export const ProjectsShowTheirCountsOpenOrClosed: Story = {
	play: async ({ canvasElement }) => {
		const stats = () => [
			...canvasElement.querySelectorAll<HTMLElement>("[data-fleet-stats]"),
		];
		await waitFor(() =>
			expect(stats().map((counts) => counts.textContent)).toEqual([
				"✋1🔥1🏃2",
				"✋1👀2✅1🏃1",
				"✅1🏃1",
				"🔍1🏃1",
			]),
		);
		const time = [...canvasElement.querySelectorAll("[data-fleet-tag]")].at(-1);
		const rightOf = (element?: Element | null) =>
			element?.getBoundingClientRect().right ?? Number.NaN;
		for (const counts of stats()) {
			await expect(
				Math.abs(rightOf(counts.lastElementChild) - rightOf(time)),
			).toBeLessThan(1);
		}
		const [open, , closed] = stats();
		await userEvent.click(within(open as HTMLElement).getByText("🔥1"));
		await expect(onToggleProjectCollapsed).not.toHaveBeenCalled();
		await userEvent.click(within(closed as HTMLElement).getByText("✅1"));
		await expect(onToggleProjectCollapsed).toHaveBeenCalledTimes(1);
	},
};

const MARKED = [
	"🚨 🏃 🧳 Move accounts 🟢 15m",
	"🏃 🚗 Driver app 🟢 13h30m",
	"⭐ 🔍 📱 Phone layout 🟢 20m",
	"👀 👆 Long press menu ⏳ 13h",
	"✋ Brand check ⏳ 6h",
];

/** However many marks a row has, its own emoji and title start under its folder's. */
export const NamesLineUpUnderTheirFolder: Story = {
	args: {
		projects: [
			project("Mobile app", "#22c55e", {
				"📌 pinned": MARKED,
				"✋ quick": [
					"⭐ 🔔 Push permission ⏳ 38m",
					"🎬 Video overlays ⏳ 11h",
				],
			}),
		],
		activeWorkspaceId: MARKED[0] ?? "",
	},
	play: async ({ canvasElement }) => {
		const left = (element: Element) => element.getBoundingClientRect().left;
		const inProject = [
			...canvasElement.querySelectorAll("[data-fleet-row-name]"),
		].filter(
			(name) =>
				!name.closest("[data-fleet-recent-section], [data-fleet-priority-row]"),
		);
		await expect(inProject).toHaveLength(7);
		const folder = canvasElement.querySelector("[data-fleet-folder]");
		if (!folder) throw new Error("No folder");
		for (const name of inProject)
			await expect(Math.abs(left(name) - left(folder))).toBeLessThan(1);
		const icons = [...canvasElement.querySelectorAll("[data-fleet-icons]")];
		await expect(icons.map((row) => row.textContent)).toEqual([
			"🚨🏃",
			"🏃",
			"⭐🔍",
			"👀",
			"⭐",
		]);
		for (const row of icons)
			for (const icon of row.children) {
				await expect(left(icon)).toBeGreaterThanOrEqual(left(row));
				await expect(icon.getBoundingClientRect().right).toBeLessThan(
					left(folder),
				);
			}
	},
};

/** Picking rows moves nothing: the check takes the time's place. */
export const PickedRowsStayPut: Story = {
	args: NamesLineUpUnderTheirFolder.args,
	play: async (context) => {
		const { canvasElement } = context;
		const nameOf = (title: string) => {
			const found = [
				...canvasElement.querySelectorAll("[data-fleet-row-name]"),
			].find(
				(name) =>
					name.textContent?.includes(title) &&
					!name.closest(
						"[data-fleet-recent-section], [data-fleet-priority-row]",
					),
			);
			if (!found) throw new Error(`No row says ${title}`);
			return found;
		};
		const user = userEvent.setup();
		await user.keyboard("{Meta>}");
		for (const title of ["Phone layout", "Driver app"])
			await user.click(nameOf(title));
		await user.keyboard("{/Meta}");
		// The open row is picked with them.
		await waitFor(() =>
			expect(canvasElement.querySelectorAll("[data-fleet-check]")).toHaveLength(
				3,
			),
		);
		await NamesLineUpUnderTheirFolder.play?.(context);
	},
};

const DARK_MODE = "⭐ 🎨 Dark mode ⏳ 31m";

/** Every row and header marked as where the user is, by its text. */
const marks = (canvasElement: HTMLElement, mark: string) =>
	[
		...canvasElement.querySelectorAll<HTMLElement>(
			`[data-fleet-open="${mark}"]`,
		),
	].map((row) => row.textContent ?? "");

export const OpenedFromItsProject: Story = {
	args: { activeWorkspaceId: DARK_MODE },
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(marks(canvasElement, "here")).toEqual([
				expect.stringContaining("Dark mode"),
			]),
		);
		await expect(marks(canvasElement, "holds")).toEqual([
			expect.stringContaining("Mobile app"),
		]);
	},
};

export const OpenedFromPriority: Story = {
	args: { activeWorkspaceId: DARK_MODE },
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(useRowPlacesStore.getState().copies.priority).toContain(DARK_MODE),
		);
		useRowPlacesStore.getState().enter("priority", DARK_MODE);
		await waitFor(() =>
			expect(marks(canvasElement, "holds")).toEqual([
				expect.stringContaining("Priority"),
			]),
		);
		await expect(marks(canvasElement, "here")).toEqual([
			expect.stringContaining("Dark mode"),
		]);
		await expect(
			canvasElement.querySelector(
				'[data-fleet-priority-row] [data-fleet-open="here"]',
			),
		).not.toBeNull();
	},
};

export const OpenUnderAFoldedProject: Story = {
	args: { activeWorkspaceId: "🔗 Broken links 🟢 5m" },
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(marks(canvasElement, "here")).toEqual([
				expect.stringContaining("Documentation"),
			]),
		);
		await expect(marks(canvasElement, "holds")).toEqual([]);
	},
};

const INVOICES = "🧾 Invoice totals ⏳ 8m";
const TAX = "🌍 Tax by country ⏳ 25m";

/** What the two sessions' Mac says they asked. */
function WithSaid({ children }: { children: ReactNode }) {
	const utils = electronTrpc.useUtils();
	useState(() => {
		const { hostId } = storyWorkspace({ id: INVOICES, name: INVOICES });
		const quick = { kind: "stop", at: Date.now(), asked: "" } as const;
		utils.window.getFleetHosts.setData(undefined, {
			[hostId]: { name: "Studio", symbol: null, ssh: null, image: null },
		});
		utils.window.getFleetSaid.setData(
			{ hostId },
			{
				[INVOICES]: { ...quick, line: "Quick: round only the total? Say yes." },
				[TAX]: { ...quick, line: "Grill: answer Q1, or say yes." },
			},
		);
	});
	return children;
}

/** Point at a row, type in its card, and the card stays until the user leaves the box. */
export const AnswerFromTheCard: Story = {
	decorators: [
		(Story) => (
			<WithSaid>
				<Story />
			</WithSaid>
		),
	],
	play: async ({ canvasElement }) => {
		const card = () => document.querySelector<HTMLElement>("[data-fleet-card]");
		const row = (name: string) => {
			const found = [
				...canvasElement.querySelectorAll<HTMLElement>("[data-fleet-row-name]"),
			].find((element) => element.textContent?.includes(name));
			if (!found) throw new Error(`No row says ${name}`);
			return found;
		};
		await userEvent.hover(row("Invoice totals"));
		await waitFor(() =>
			expect(card()).toHaveTextContent("Round only the total?"),
		);
		const reply = await within(document.body).findByRole("textbox", {
			name: "Reply",
		});
		await userEvent.click(reply);
		await userEvent.keyboard("only the total");
		await userEvent.hover(row("Tax by country"));
		await new Promise((resolve) => setTimeout(resolve, 600));
		await expect(card()).toHaveTextContent("Round only the total?");
		await expect(reply).toHaveValue("only the total");
		reply.blur();
		await waitFor(() => expect(card()).toBeNull());
	},
};
