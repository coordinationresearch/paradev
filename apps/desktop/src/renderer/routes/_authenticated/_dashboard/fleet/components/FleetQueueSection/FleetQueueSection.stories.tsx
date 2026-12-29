import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { type ReactNode, useState } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarLanesStoryContent } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarLanesStory/components/SidebarLanesStoryContent";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { FLEET_SIDEBAR_PANEL_CLASS } from "../../utils/flatShell";
import { useFleetSettings } from "../../utils/fleetSettings";
import { useGoneMacsStore } from "../../utils/goneMacs";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { useQueueRanks } from "../../utils/queueRows";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { storyTimes } from "../../utils/recentSessions/fixtures";
import { useRowPlacesStore } from "../../utils/rowPlaces";
import { FleetPrioritySection } from "../FleetPrioritySection";
import { FleetRecentSection } from "../FleetRecentSection";
import { FleetQueueSection } from "./FleetQueueSection";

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
const CARDS = "✋ 💳 Card retries ⏳ 2h";
const PUSH = "✋ 🔔 Push permission ⏳ 4h";
const UPLOADS = "👀 🖼️ Image uploads ⏳ 1h";

function QueueStory({
	projects,
	activeWorkspaceId = null,
	isHeld = false,
}: {
	projects: DashboardSidebarProject[];
	activeWorkspaceId?: string | null;
	isHeld?: boolean;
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
				<FleetQueueSection
					pinnedWorkspaces={[]}
					projects={projects}
					folders={projects}
					sessionWorkspaces={[]}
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
	component: QueueStory,
	beforeEach: () => {
		useRecentSessionsStore.setState({ times: storyTimes([LABELS, UPLOADS]) });
		useOpenedFoldersStore.setState({ ids: [] });
		useQueueRanks.setState({ ranks: new Map() });
		useFleetSettings.setState({ showsMacs: false });
		return prepareSidebarStory();
	},
	args: { projects: PROJECTS },
} satisfies Meta<typeof QueueStory>;

export default meta;
type Story = StoryObj<typeof meta>;

const queue = (canvasElement: HTMLElement) =>
	[
		...canvasElement.querySelectorAll<HTMLElement>("[data-fleet-queue-row]"),
	].map((row) => row.dataset.fleetQueueRow);

/** The three marked sessions are Priority's, so 13 are left. */
export const TheLaunchersOrderUnderRecent: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => expect(queue(canvasElement)).toHaveLength(10));
		await expect(queue(canvasElement).slice(0, 3)).toEqual([
			PUSH,
			CARDS,
			UPLOADS,
		]);
		await userEvent.click(
			await canvas.findByRole("button", { name: "Show 3 more" }),
		);
		await waitFor(() => expect(queue(canvasElement)).toHaveLength(13));
		await userEvent.click(
			await canvas.findByRole("button", { name: "Show less" }),
		);
		await waitFor(() => expect(queue(canvasElement)).toHaveLength(10));
	},
};

/** ⌘↑ and ⌘↓ step through these. */
export const ReportsTheRowsOnScreen: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const reported = () => useRowPlacesStore.getState().copies.queue;
		await waitFor(() => expect(reported()).toHaveLength(10));
		await expect(reported()).toEqual(queue(canvasElement));
		await userEvent.click(
			await canvas.findByRole("button", { name: "Show 3 more" }),
		);
		await waitFor(() => expect(reported()).toHaveLength(13));
		await userEvent.click(await canvas.findByRole("button", { name: "Queue" }));
		await waitFor(() => expect(reported()).toHaveLength(0));
	},
};

/** A filed row's name carries no icon, and one that does shows it once. */
export const EachRowShowsItsStage: Story = {
	args: {
		projects: [
			project("Docs", "#f97316", {
				"🔥 grill": ["🧭 Outline ⏳ 2h"],
				"👀 review": ["👀 🖼️ Image uploads ⏳ 1h"],
			}),
		],
	},
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(queue(canvasElement)).toHaveLength(2));
		const names = [
			...canvasElement.querySelectorAll(
				"[data-fleet-queue-row] [data-fleet-row-name]",
			),
		].map((name) => [
			name.querySelector("[data-fleet-stage]")?.textContent,
			name.textContent?.match(/[🔥👀]/gu)?.length,
		]);
		await expect(names).toEqual([
			["👀", 1],
			["🔥", 1],
		]);
	},
};

/** The sorter is sure of the upload's answer, so it goes above the longer waits. */
export const ASureAnswerGoesFirst: Story = {
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(queue(canvasElement)[0]).toBe(PUSH));
		const { hostId } = storyWorkspace({ id: UPLOADS, name: UPLOADS });
		useQueueRanks
			.getState()
			.setRanks([{ id: UPLOADS, hostId, score: 2, green: true, since: null }]);
		await waitFor(() => expect(queue(canvasElement)[0]).toBe(UPLOADS));
	},
};

/** Card retries runs on another Mac and the rest here; Settings, Fleet turns the column on. */
export const EachRowEndsInItsMac: Story = {
	args: {
		projects: PROJECTS.map((entry) => ({
			...entry,
			children: entry.children.map((child) =>
				child.type === "section"
					? {
							...child,
							section: {
								...child.section,
								workspaces: child.section.workspaces.map((workspace) =>
									workspace.id === CARDS
										? {
												...workspace,
												hostId: "another-mac",
												hostType: "remote-device" as const,
												hostIsOnline: true,
											}
										: workspace,
								),
							},
						}
					: child,
			),
		})),
	},
	play: async ({ canvasElement }) => {
		const columns = () => [
			...canvasElement.querySelectorAll<HTMLElement>(
				"[data-fleet-queue-row] [data-fleet-mac-column]",
			),
		];
		await waitFor(() => expect(queue(canvasElement)).toHaveLength(10));
		await expect(columns()).toHaveLength(0);
		useFleetSettings.setState({ showsMacs: true });
		await waitFor(() => expect(columns()).toHaveLength(10));
		const remote = columns().filter(
			(column) => column.dataset.fleetMacColumn === "remote-device",
		);
		await expect(
			remote.map(
				(column) =>
					column.closest<HTMLElement>("[data-fleet-queue-row]")?.dataset
						.fleetQueueRow,
			),
		).toEqual([CARDS]);
		const lefts = columns().map(
			(column) => column.getBoundingClientRect().left,
		);
		await expect(new Set(lefts).size).toBe(1);
	},
};

const DESKTOP = `data:image/svg+xml,${encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M1 3h14v8H1zM6 12h4v2H6z"/></svg>',
)}`;

function WithOfflineMac({ children }: { children: ReactNode }) {
	const utils = electronTrpc.useUtils();
	useState(() => {
		utils.window.getFleetHosts.setData(undefined, {
			"offline-mac": {
				name: "Studio32",
				symbol: null,
				ssh: null,
				key: "Studio32",
				takes: "worker",
				image: DESKTOP,
			},
		});
	});
	return children;
}

const onOfflineMac = (names: readonly string[]) =>
	PROJECTS.map((entry) => ({
		...entry,
		children: entry.children.map((child) =>
			child.type === "section"
				? {
						...child,
						section: {
							...child.section,
							workspaces: child.section.workspaces.map((workspace) =>
								names.includes(workspace.id)
									? {
											...workspace,
											hostId: "offline-mac",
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

/** Two questions sit on a Mac that is gone: gray, under everything the user can answer. */
export const AGoneMacsRowsAreGrayAndLast: Story = {
	args: { projects: onOfflineMac([CARDS, UPLOADS]) },
	decorators: [
		(Story) => (
			<WithOfflineMac>
				<Story />
			</WithOfflineMac>
		),
	],
	play: async ({ canvasElement }) => {
		const gone = () =>
			[
				...canvasElement.querySelectorAll<HTMLElement>(
					"[data-fleet-queue-row]:has([data-fleet-gone])",
				),
			].map((row) => row.dataset.fleetQueueRow);
		await waitFor(() => expect(queue(canvasElement)).toHaveLength(10));
		await expect(gone()).toEqual([]);
		useGoneMacsStore.setState({ gone: new Set(["offline-mac"]) });
		await userEvent.click(
			await within(canvasElement).findByRole("button", { name: "Show 3 more" }),
		);
		await waitFor(() => expect(gone()).toHaveLength(2));
		await expect(queue(canvasElement).slice(-2)).toEqual(gone());
		for (const mark of within(canvasElement).getAllByRole("img", {
			name: "Studio32 is offline",
		})) {
			await expect(mark).toHaveClass("text-red-500");
			await expect(mark).toBeVisible();
		}
		const cells = [
			...canvasElement.querySelectorAll(
				"[data-fleet-gone] [data-fleet-time-cell]",
			),
		].map((cell) => cell.getBoundingClientRect().width);
		await expect(new Set(cells).size).toBe(1);
	},
	beforeEach: () => () => useGoneMacsStore.setState({ gone: new Set() }),
};

export const FoldedCountsWhatWaitsOnHim: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("button", { name: "Queue" }));
		await canvas.findByRole("button", { name: "Queue 3" });
		await waitFor(() => expect(queue(canvasElement)).toHaveLength(0));
	},
};

export const NothingStaged: Story = {
	args: { projects: [project("Docs", "#f97316", { "🗂️ mine": ["🗒️ Notes"] })] },
	play: async ({ canvasElement }) => {
		await within(canvasElement).findByText("Docs");
		await expect(
			canvasElement.querySelector("[data-fleet-queue-section]"),
		).toBeNull();
	},
};

/** The user answers the top one from Queue, and ⌘↓ goes on from there. */
export const AnsweredInQueueKeepsItsSpot: Story = {
	render: () => {
		const [isAnswered, setIsAnswered] = useState(false);
		const answered = [
			...PROJECTS.slice(0, 2),
			project("Mobile", "#22c55e", { "🏃 running": [PUSH] }),
		];
		return (
			<>
				<button type="button" onClick={() => setIsAnswered(true)}>
					Answer
				</button>
				<QueueStory projects={isAnswered ? answered : PROJECTS} />
			</>
		);
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => expect(queue(canvasElement)[0]).toBe(PUSH));
		useRowPlacesStore.getState().enter("queue", PUSH);
		await userEvent.click(canvas.getByRole("button", { name: "Answer" }));
		await waitFor(() => expect(queue(canvasElement)[0]).toBe(CARDS));
		await expect(useRowPlacesStore.getState().places[0]).toMatchObject({
			section: "queue",
			index: 0,
			isAnswered: true,
		});
	},
};

const inRunning = (name: string) =>
	PROJECTS.map((entry) => ({
		...entry,
		children: entry.children.map((child) =>
			child.type === "section" &&
			child.section.workspaces.some(({ id }) => id === name)
				? {
						...child,
						section: { ...child.section, name: "🏃 running" },
					}
				: child,
		),
	}));

/** The user answers the second one, and a blue line stays where it was until the user steps on. */
export const ALineShowsWhereStepsGoOnFrom: Story = {
	args: { activeWorkspaceId: CARDS },
	render: (args) => {
		const [isAnswered, setIsAnswered] = useState(false);
		return (
			<>
				<button type="button" onClick={() => setIsAnswered(true)}>
					Answer
				</button>
				<QueueStory
					{...args}
					projects={isAnswered ? inRunning(CARDS) : PROJECTS}
				/>
			</>
		);
	},
	beforeEach: () => {
		useRowPlacesStore.setState({ openId: null, openedAt: 0, places: [] });
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const marked = () =>
			[...canvasElement.querySelectorAll("[data-fleet-step-mark]")].map(
				(mark) =>
					mark.closest<HTMLElement>("[data-fleet-queue-row]")?.dataset
						.fleetQueueRow,
			);
		await waitFor(() => expect(queue(canvasElement)[1]).toBe(CARDS));
		const { enter, opened } = useRowPlacesStore.getState();
		enter("queue", CARDS);
		opened(CARDS);
		await expect(marked()).toEqual([]);
		await userEvent.click(canvas.getByRole("button", { name: "Answer" }));
		await waitFor(() => expect(marked()).toEqual([UPLOADS]));
		await expect(queue(canvasElement)[1]).toBe(UPLOADS);
		useRowPlacesStore.getState().enter("queue", UPLOADS);
		await waitFor(() => expect(marked()).toEqual([]));
		useRowPlacesStore.getState().failed(UPLOADS);
		await waitFor(() => expect(marked()).toEqual([UPLOADS]));
	},
};
