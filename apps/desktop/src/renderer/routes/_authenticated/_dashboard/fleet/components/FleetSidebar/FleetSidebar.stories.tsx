import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { type ReactNode, useState } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarLanesStoryContent } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarLanesStory/components/SidebarLanesStoryContent";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import { showHeaderCounts } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/showHeaderCounts";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { useCommandHeldStore } from "../../utils/commandHeld";
import { FLEET_SIDEBAR_PANEL_CLASS } from "../../utils/flatShell";
import { useFleetSettings } from "../../utils/fleetSettings";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { useProjectNumbersStore } from "../../utils/projectNumbers";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { storyTimes } from "../../utils/recentSessions/fixtures";
import { useRowPlacesStore } from "../../utils/rowPlaces";
import { useTierCollapseStore } from "../../utils/tierCollapse";
import { FleetGlideList } from "../FleetGlideList";
import { FleetPrioritySection } from "../FleetPrioritySection";
import { FleetQueueSection } from "../FleetQueueSection";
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
			"🕒 scheduled": ["🖨️ Print proofs 🟢 18h"],
			"💤 parked": ["🎛️ Form fields"],
		},
		true,
	),
];

const onToggleProjectCollapsed = fn();

function FleetSidebarStory({
	projects,
	activeWorkspaceId,
	isShort = false,
	hasQueue = false,
}: {
	projects: DashboardSidebarProject[];
	activeWorkspaceId: string;
	/** In a window too short for the list, so it scrolls. */
	isShort?: boolean;
	/** With Queue under Recent, as the app has it while sessions wait. */
	hasQueue?: boolean;
}) {
	return (
		<div
			className={cn(
				FLEET_SIDEBAR_PANEL_CLASS,
				"w-80 py-2",
				isShort && "h-80 overflow-y-auto",
			)}
			data-testid="fleet-sidebar"
			data-workspace-selection-surface
		>
			<SidebarStoryFrame
				projects={projects}
				activeWorkspaceId={activeWorkspaceId}
			>
				<FleetGlideList>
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
					{hasQueue && (
						<FleetQueueSection
							pinnedWorkspaces={[]}
							projects={projects}
							folders={projects}
							sessionWorkspaces={[]}
							isHeld={false}
							onWorkspaceHover={() => {}}
						/>
					)}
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
				</FleetGlideList>
			</SidebarStoryFrame>
		</div>
	);
}

const meta = {
	component: FleetSidebarStory,
	beforeEach: () => {
		useRecentSessionsStore.setState({ times: storyTimes([WEBHOOKS, UPLOADS]) });
		useOpenedFoldersStore.setState({ ids: [] });
		useRowPlacesStore.setState({ openId: null, openedAt: 0, places: [] });
		return prepareSidebarStory();
	},
	args: { projects: PROJECTS, activeWorkspaceId: WEBHOOKS },
} satisfies Meta<typeof FleetSidebarStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The picture on the fork's front page. */
export const WholeSidebar: Story = {
	args: { hasQueue: true },
	beforeEach: () => {
		const { collapsed } = useTierCollapseStore.getState();
		useTierCollapseStore.setState({ collapsed: { ...collapsed, queue: true } });
		return () => useTierCollapseStore.setState({ collapsed });
	},
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByText("🧮 Rounding errors"),
		).toBeVisible();
		await expect(canvasElement).not.toHaveTextContent("done ~");
		// Priority has the other two of the five that wait.
		await expect(
			canvasElement.querySelector('[data-fleet-section="queue"]'),
		).toHaveTextContent("3");
	},
};

/** Each section and project shows its number in its icon's place, and no name moves. */
export const NumbersWhileCommandIsHeld: Story = {
	beforeEach: () => {
		useProjectNumbersStore
			.getState()
			.setIds([
				"priority",
				"recent",
				null,
				...PROJECTS.map(({ id }) => id),
				null,
				"sessions",
			]);
		return () => {
			useCommandHeldStore.setState({ isHeld: false });
			useProjectNumbersStore.getState().setIds([]);
		};
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(
			canvas.queryByRole("button", { name: "Projects" }),
		).not.toBeInTheDocument();
		const rows = [
			...canvasElement.querySelectorAll<HTMLElement>(
				"[data-fleet-section], [data-fleet-project]",
			),
		];
		const lefts = () =>
			rows.map(
				(row) => row.querySelector(".truncate")?.getBoundingClientRect().left,
			);
		const atRest = lefts();
		await expect(new Set(atRest).size).toBe(1);
		useCommandHeldStore.setState({ isHeld: true });
		const numbers = () =>
			rows.map((row) => row.querySelector("[data-fleet-number]")?.textContent);
		await waitFor(() =>
			expect(numbers()).toEqual(["⌘1", "⌘2", "⌘4", "⌘5", "⌘6", "⌘7", "⌘9"]),
		);
		await expect(lefts()).toEqual(atRest);
	},
};

/** Pointed at, every project ends in its stage counts, in the rows' times' column. A count opens a closed project and never closes an open one. */
export const ProjectsShowTheirCountsOpenOrClosed: Story = {
	beforeEach: showHeaderCounts,
	play: async ({ canvasElement }) => {
		const stats = () => [
			...canvasElement.querySelectorAll<HTMLElement>("[data-fleet-stats]"),
		];
		await waitFor(() =>
			expect(stats().map((counts) => counts.textContent)).toEqual([
				"✋1🔥1🏃2",
				"✋1👀2✅1🏃1",
				"✅1🏃1",
				"🔍1🏃1🕒1",
			]),
		);
		const status = canvasElement.querySelector("[data-fleet-stage-slot]");
		const rightOf = (element?: Element | null) =>
			element?.getBoundingClientRect().right ?? Number.NaN;
		for (const counts of stats()) {
			await expect(
				Math.abs(rightOf(counts.lastElementChild) - rightOf(status)),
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
	"🏃 🚗 Driver app 🟢 14h",
	"⭐ 🔍 📱 Phone layout 🟢 20m",
	"👀 👆 Long press menu ⏳ 13h",
	"✋ Brand check ⏳ 6h",
];

/**
 * However many marks a row has, its own emoji and title start under its
 * project's name. Its folder's emoji and name are under the project's icon and
 * name, with the chevron at the right, and the open one's bar is as wide.
 */
export const NamesLineUpUnderTheirProject: Story = {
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
		const [first] = inProject;
		if (!first) throw new Error("No row");
		const title = within(
			within(canvasElement).getByTestId("fleet-sidebar"),
		).getByText("Mobile app", { selector: "[data-fleet-project] *" });
		const tile = title.previousElementSibling;
		if (!tile) throw new Error("No project icon");
		for (const name of inProject)
			await expect(Math.abs(left(name) - left(title))).toBeLessThan(1);
		const folders = [...canvasElement.querySelectorAll("[data-fleet-folder]")];
		await expect(folders).toHaveLength(2);
		for (const folder of folders) {
			const [emoji, name] = folder.children;
			if (!emoji || !name) throw new Error("No folder emoji or name");
			await expect(Math.abs(left(emoji) - left(tile))).toBeLessThan(1);
			await expect(emoji.clientWidth).toBe(tile.clientWidth);
			await expect(Math.abs(left(name) - left(title))).toBeLessThan(1);
			const chevron = folder
				.closest('[role="button"]')
				?.querySelector("svg")
				?.getBoundingClientRect();
			await expect(chevron?.left).toBeGreaterThan(
				folder.getBoundingClientRect().right,
			);
		}
		const bars = [
			...canvasElement.querySelectorAll('[data-fleet-open="holds"]'),
		].map((bar) => bar.getBoundingClientRect());
		await expect(bars).toHaveLength(2);
		await expect(bars[0]?.left).toBe(bars[1]?.left);
		await expect(bars[0]?.right).toBe(bars[1]?.right);
		const stages = [
			...canvasElement.querySelectorAll(
				"[data-fleet-stage-slot] [data-fleet-stage]",
			),
		];
		await expect(stages.length).toBeGreaterThan(0);
		for (const stage of stages) {
			const row = stage.closest("[data-fleet-row]");
			const time = row?.querySelector("[data-fleet-tag]");
			const box = stage.getBoundingClientRect();
			await expect(
				(row?.getBoundingClientRect().right ?? 0) - box.right,
			).toBeLessThan(12);
			if (time)
				await expect(time.getBoundingClientRect().right).toBeLessThan(box.left);
		}
		const marks = [...canvasElement.querySelectorAll("[data-fleet-row-mark]")];
		await expect(
			marks.map((mark) =>
				mark.querySelector("svg")?.getAttribute("aria-label"),
			),
		).toEqual(["Urgent", "Important", "Important"]);
		for (const mark of marks) {
			const name = mark.closest("[data-fleet-row-name]");
			const line = name?.getBoundingClientRect();
			const box = mark.getBoundingClientRect();
			await expect(name && left(name)).toBe(left(first));
			await expect(box.left - (line?.left ?? 0)).toBeLessThan(18);
			await expect(box.top).toBeGreaterThanOrEqual(line?.top ?? 0);
		}
	},
};

/** Picking rows moves nothing: the check takes the stage's place. */
export const PickedRowsStayPut: Story = {
	args: NamesLineUpUnderTheirProject.args,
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
		await NamesLineUpUnderTheirProject.play?.(context);
	},
};

/** Bars 2px apart with 10px corners, and no dead press between them. */
export const RowsAtNormalHeight: Story = {
	args: NamesLineUpUnderTheirProject.args,
	beforeEach: () => {
		document.documentElement.dataset.fleetRows = "normal";
		return () => {
			delete document.documentElement.dataset.fleetRows;
		};
	},
	play: async ({ canvasElement }) => {
		const rows =
			canvasElement.querySelectorAll<HTMLElement>("[data-fleet-row]");
		await expect(rows.length).toBeGreaterThan(4);
		for (const row of rows) {
			const { borderTopWidth, borderRadius, backgroundClip } =
				getComputedStyle(row);
			await expect(row.getBoundingClientRect().height).toBe(33);
			await expect([borderTopWidth, borderRadius, backgroundClip]).toEqual([
				"1px",
				"10px / 11px",
				"padding-box",
			]);
			const press = row.querySelector('[role="button"]');
			await expect(press?.getBoundingClientRect().height).toBe(33);
			const name = row.querySelector("[data-fleet-row-name]");
			if (name) await expect(getComputedStyle(name).fontSize).toBe("14px");
		}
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
			expect.stringContaining("review"),
		]);
		await expect(marks(canvasElement, "also")).toEqual([
			expect.stringContaining("Dark mode"),
		]);
	},
};

const [BILLING, MOBILE, ...OTHERS] = PROJECTS as [
	DashboardSidebarProject,
	DashboardSidebarProject,
];
const UPLOADS_ANSWERED = [
	BILLING,
	project("Mobile app", "#22c55e", {
		"✋ quick": ["🚨 🔔 Push permission ⏳ 38m"],
		"👀 review": [DARK_MODE],
		"✅ done": ["🐛 Crash on launch"],
		"🏃 running": ["🔎 Search filters 🟢 40m", UPLOADS],
	}),
	...OTHERS,
];

/** Reports a project's rows as the sidebar's shortcuts hook does. */
function reportLanes(
	{ id: projectId, children }: DashboardSidebarProject,
	asking: string[],
) {
	const rows = children.flatMap((child) =>
		child.type === "section"
			? child.section.workspaces.map(
					({ id }) => [id, { projectId, sectionId: child.section.id }] as const,
				)
			: [],
	);
	useRowPlacesStore.getState().setLanes(
		rows.map(([id]) => id),
		new Set(asking),
		new Map(rows),
	);
}

/** Uploads was last in Review, so once answered the blue line is under the row above it there. */
export const AnsweredInItsProjectLeavesALine: Story = {
	args: { activeWorkspaceId: UPLOADS },
	render: (args) => {
		const [isAnswered, setIsAnswered] = useState(false);
		return (
			<>
				<button type="button" onClick={() => setIsAnswered(true)}>
					Answer
				</button>
				<FleetSidebarStory
					{...args}
					projects={isAnswered ? UPLOADS_ANSWERED : PROJECTS}
				/>
			</>
		);
	},
	play: async ({ canvasElement }) => {
		reportLanes(MOBILE, [UPLOADS]);
		const { enter, opened } = useRowPlacesStore.getState();
		enter("lanes", UPLOADS);
		opened(UPLOADS);
		await expect(
			canvasElement.querySelector("[data-fleet-step-mark]"),
		).toBeNull();
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Answer" }),
		);
		reportLanes(UPLOADS_ANSWERED[1] as DashboardSidebarProject, []);
		await waitFor(() =>
			expect(
				[
					...canvasElement.querySelectorAll<HTMLElement>(
						"[data-fleet-step-mark]",
					),
				].map((mark) => [
					mark.dataset.fleetStepMark,
					mark.closest<HTMLElement>("[data-fleet-row]")?.dataset.fleetRow,
				]),
			).toEqual([["bottom", DARK_MODE]]),
		);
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

const MOVE = "⭐ 🏃 📦 Move accounts 🟢 15m";
const openInPriority = (canvasElement: HTMLElement, mark: string) =>
	canvasElement.querySelector(
		`[data-fleet-priority-section] [data-fleet-open="${mark}"]`,
	)?.textContent;

/** A marked session that runs is folded out of Priority, except while it's open. */
export const OpenWhileItRuns: Story = {
	args: {
		projects: [
			...PROJECTS,
			project("Accounts", "#ec4899", {
				"🏃 running": [MOVE, "⭐ 🏃 🧭 Invoices 🟢 8m"],
			}),
		],
		activeWorkspaceId: MOVE,
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() =>
			expect(openInPriority(canvasElement, "also")).toContain("Move accounts"),
		);
		await expect(marks(canvasElement, "here")).toEqual([
			expect.stringContaining("Move accounts"),
		]);
		await canvas.findByRole("button", { name: "Show 1 running" });

		useRowPlacesStore.getState().enter("priority", MOVE);
		await waitFor(() =>
			expect(openInPriority(canvasElement, "here")).toContain("Move accounts"),
		);
		await expect(marks(canvasElement, "also")).toEqual([
			expect.stringContaining("Move accounts"),
		]);

		const header = canvas.getByRole("button", { name: "Priority" });
		await userEvent.click(header);
		await waitFor(() =>
			expect(openInPriority(canvasElement, "also")).toContain("Priority"),
		);
		await expect(marks(canvasElement, "here")).toEqual([
			expect.stringContaining("Move accounts"),
		]);
		await userEvent.click(header);
		await waitFor(() =>
			expect(openInPriority(canvasElement, "also")).toContain("Move accounts"),
		);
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

const ROUNDING = "🧮 Rounding errors 🟢 8m · done ~7:00";

const withRunningFolded = (projects: DashboardSidebarProject[]) =>
	projects.map((project) => ({
		...project,
		children: project.children.map((child) =>
			child.type === "section" && child.section.name === "🏃 running"
				? { ...child, section: { ...child.section, isCollapsed: true } }
				: child,
		),
	}));

/** The user writes to a session whose row is folded away in Running: it joins Recent, and the list stays where the user left it. */
export const SendingToAFoldedSessionKeepsHisPlace: Story = {
	args: {
		projects: withRunningFolded(PROJECTS),
		activeWorkspaceId: ROUNDING,
		isShort: true,
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		useRowPlacesStore.getState().opened(ROUNDING);
		useRowPlacesStore.setState({ openedAt: 0 });
		const list = canvas.getByTestId("fleet-sidebar");
		list.scrollTop = list.scrollHeight;
		const lastProject = () =>
			canvas.getByText("Design system").getBoundingClientRect().top;
		await waitFor(() => expect(list.scrollTop).toBeGreaterThan(100));
		await new Promise((resolve) => setTimeout(resolve, 100));
		const before = lastProject();

		useRecentSessionsStore.getState().remember(ROUNDING);
		await waitFor(() =>
			expect(
				canvasElement.querySelector(
					`[data-fleet-recent-row="${CSS.escape(ROUNDING)}"]`,
				),
			).not.toBeNull(),
		);
		await new Promise((resolve) => setTimeout(resolve, 400));
		await expect(Math.abs(lastProject() - before)).toBeLessThan(1);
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
			[hostId]: {
				name: "Studio",
				symbol: null,
				ssh: null,
				key: "Studio",
				takes: "worker",
				image: null,
			},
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

/** Settings, Fleet, Detailed: a second line says what each session wants, under its name. */
export const RowsWithWhatEachSaid: Story = {
	decorators: [
		(Story) => (
			<WithSaid>
				<Story />
			</WithSaid>
		),
	],
	beforeEach: () => {
		document.documentElement.dataset.fleetRows = "detailed";
		useFleetSettings.setState({ rowHeight: "detailed" });
		return () => {
			delete document.documentElement.dataset.fleetRows;
			useFleetSettings.setState({ rowHeight: "compact" });
		};
	},
	play: async ({ canvasElement }) => {
		const lines = () => [
			...canvasElement.querySelectorAll<HTMLElement>("[data-fleet-said]"),
		];
		await waitFor(() =>
			expect(lines().map((line) => line.textContent)).toEqual(
				expect.arrayContaining([
					"Round only the total? Say yes.",
					"Answer Q1, or say yes.",
				]),
			),
		);
		for (const line of lines()) {
			const row = line.closest<HTMLElement>("[data-fleet-row]");
			const name = row?.querySelector("[data-fleet-row-name]");
			if (!row || !name) throw new Error("A line outside a row");
			await expect(row.getBoundingClientRect().height).toBe(44);
			const said = line.getBoundingClientRect();
			await expect(said.left).toBe(name.getBoundingClientRect().left);
			await expect(said.top).toBeGreaterThanOrEqual(
				name.getBoundingClientRect().bottom,
			);
		}
		const quiet = canvasElement.querySelector(
			"[data-fleet-row]:not(:has([data-fleet-said]))",
		);
		await expect(quiet?.getBoundingClientRect().height).toBe(44);
	},
};

/** Point at a row, then at the next one: the card says what each wants, and takes nothing. */
export const PreviewFromTheRow: Story = {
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
		await expect(card()?.querySelector("button, textarea")).toBeNull();
		await userEvent.hover(row("Tax by country"));
		await waitFor(() => expect(card()).toHaveTextContent("Answer Q1"));
	},
};

const OUT_OF_THE_FOLD = [
	project("Billing service", "#3b82f6", {
		"✋ quick": [INVOICES],
		"🔥 grill": [TAX, ROUNDING],
		"🏃 running": [WEBHOOKS],
	}),
	MOBILE,
	...OTHERS,
];

/** Its folded row was never on screen, so it unfolds in its new place. */
export const LeavingAFoldedFolderDoesntGlide: Story = {
	args: { activeWorkspaceId: UPLOADS },
	render: (args) => {
		const [hasLeft, setHasLeft] = useState(false);
		return (
			<>
				<button type="button" onClick={() => setHasLeft(true)}>
					Move
				</button>
				<FleetSidebarStory
					{...args}
					projects={withRunningFolded(hasLeft ? OUT_OF_THE_FOLD : PROJECTS)}
				/>
			</>
		);
	},
	play: async ({ canvasElement }) => {
		const shown = () =>
			[
				...canvasElement.querySelectorAll<HTMLElement>("[data-fleet-row]"),
			].filter(
				(row) =>
					row.dataset.fleetRow === ROUNDING && row.closest("[inert]") === null,
			);
		await waitFor(() => expect(shown()).toHaveLength(0));
		const properties = new Promise<string[]>((resolve) => {
			const changes = new MutationObserver(() => {
				const [row] = shown();
				if (!row) return;
				changes.disconnect();
				resolve(
					row
						.getAnimations()
						.flatMap(({ effect }) => (effect as KeyframeEffect).getKeyframes())
						.flatMap((frame) => Object.keys(frame)),
				);
			});
			changes.observe(canvasElement, { childList: true, subtree: true });
		});
		within(canvasElement).getByRole("button", { name: "Move" }).click();
		await expect(await properties).not.toContain("transform");
	},
};
