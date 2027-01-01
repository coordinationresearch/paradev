import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { useLayoutEffect, useState } from "react";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useCleanView } from "../../hooks/useCleanView";
import { useLeavingLanes } from "../../hooks/useLeavingLanes";
import { useLeavingRows } from "../../hooks/useLeavingRows";
import { FLEET_SIDEBAR_PANEL_CLASS } from "../../utils/flatShell";
import {
	DEFAULT_FLEET_SETTINGS,
	useFleetSettings,
} from "../../utils/fleetSettings";
import { LINGER_MS } from "../../utils/leavingRows";
import {
	LeavingIdsProvider,
	LeavingNowProvider,
} from "../../utils/leavingRowsContext";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { orderFleetSidebar } from "../../utils/orderSidebar";
import { useQueueRanks } from "../../utils/queueRows";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { useRowPlacesStore } from "../../utils/rowPlaces";
import { useTierCollapseStore } from "../../utils/tierCollapse";
import { FleetCleanList } from "../FleetCleanList";
import { FleetGlideList } from "../FleetGlideList";

const DATE = new Date("2026-12-01T09:00:00.000Z");
const CARDS = "cards";
const LAYOUT = "layout";
const INVITES = "invites";

type Folders = Record<string, [id: string, name: string][]>;

function project(
	name: string,
	color: string,
	folders: Folders,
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
		children: Object.entries(folders).map(([folder, rows], tabOrder) => ({
			type: "section",
			section: {
				id: `${name}-${folder}`,
				projectId: name,
				name: folder,
				createdAt: DATE,
				isCollapsed: false,
				tabOrder,
				color: null,
				workspaces: rows.map(([id, row]) =>
					storyWorkspace({ id, projectId: name, name: row }),
				),
			},
		})),
	};
}

const DOCS = project("Docs", "#f97316", {
	"🔥 grill": [["guide", "📚 Setup guide ⏳ 25m"]],
	"✅ done": [["links", "🔗 Broken links ⏳ 3h"]],
});
const BEFORE = [
	project("Billing", "#3b82f6", {
		"✋ quick": [
			[INVITES, "⭐ 🤝 Invite emails ⏳ 4m"],
			[CARDS, "💳 Card retries ⏳ 12m"],
			["totals", "🧾 Invoice totals ⏳ 38m"],
		],
		"👀 review": [["labels", "📦 Shipping labels ⏳ 2h"]],
		"✅ done": [["dates", "🚚 Ship dates ⏳ 6h"]],
	}),
	project("Mobile", "#22c55e", {
		"✋ quick": [[LAYOUT, "📱 Tablet layout ⏳ 9m"]],
		"👀 review": [["dark", "🎨 Dark mode ⏳ 31m"]],
	}),
	DOCS,
];
/** Card retries is done, and the user answered the other two. */
const AFTER = [
	project("Billing", "#3b82f6", {
		"✋ quick": [["totals", "🧾 Invoice totals ⏳ 38m"]],
		"👀 review": [["labels", "📦 Shipping labels ⏳ 2h"]],
		"✅ done": [
			["dates", "🚚 Ship dates ⏳ 6h"],
			[CARDS, "💳 Card retries"],
		],
		"🏃 running": [[INVITES, "⭐ 🤝 Invite emails 🟢 10m"]],
	}),
	project("Mobile", "#22c55e", {
		"👀 review": [["dark", "🎨 Dark mode ⏳ 31m"]],
		"🏃 running": [[LAYOUT, "📱 Tablet layout 🟢 20m"]],
	}),
	DOCS,
];

const NO_ROWS: never[] = [];
const NO_IDS: ReadonlySet<string> = new Set();

function Sidebar({
	projects,
	openId,
	lingerMs,
	isHeld,
}: {
	projects: DashboardSidebarProject[];
	openId: string | null;
	lingerMs: number;
	isHeld: boolean;
}) {
	const { shown, leavingNow } = useLeavingRows(
		{
			groups: projects,
			pinnedWorkspaces: NO_ROWS,
			sessionWorkspaces: NO_ROWS,
			sessionChildren: NO_ROWS,
		},
		{ isHeld, isOff: false, lingerMs },
	);
	const sorted = orderFleetSidebar(shown.groups);
	const view = useCleanView({
		isEnabled: true,
		projects: sorted,
		pinnedWorkspaces: NO_ROWS,
		sessionChildren: NO_ROWS,
		openId,
		goneIds: NO_IDS,
	});
	const leavingIds = useLeavingLanes({
		leavingNow,
		shown: sorted,
		sessions: NO_ROWS,
		sort: orderFleetSidebar,
		cleanView: view,
		openId,
		goneIds: NO_IDS,
	});
	useLayoutEffect(() => {
		useRowPlacesStore.getState().setLanes([...(view?.shownIds ?? [])]);
	}, [view]);
	if (!view) return null;
	return (
		<FleetGlideList>
			<LeavingNowProvider value={leavingNow}>
				<LeavingIdsProvider value={leavingIds}>
					<FleetCleanList
						view={view}
						pinnedWorkspaces={NO_ROWS}
						projects={sorted}
						folders={sorted}
						sessionWorkspaces={NO_ROWS}
						isHeld={isHeld}
						onWorkspaceHover={() => {}}
					/>
				</LeavingIdsProvider>
			</LeavingNowProvider>
		</FleetGlideList>
	);
}

function LeavingStory({
	openId = null,
	lingerMs = LINGER_MS,
	isHeld = false,
}: {
	openId?: string | null;
	lingerMs?: number;
	/** As with the pointer over the sidebar. */
	isHeld?: boolean;
}) {
	const [hasChanged, setHasChanged] = useState(false);
	const projects = hasChanged ? AFTER : BEFORE;
	return (
		<>
			<button type="button" onClick={() => setHasChanged(!hasChanged)}>
				Change statuses
			</button>
			<div
				className={cn(
					FLEET_SIDEBAR_PANEL_CLASS,
					"h-[480px] w-72 overflow-y-auto py-2",
				)}
				data-workspace-selection-surface
			>
				<SidebarStoryFrame projects={projects} activeWorkspaceId={openId}>
					<Sidebar
						projects={projects}
						openId={openId}
						lingerMs={lingerMs}
						isHeld={isHeld}
					/>
				</SidebarStoryFrame>
			</div>
		</>
	);
}

const meta = {
	component: LeavingStory,
	beforeEach: () => {
		useFleetSettings.setState({
			...DEFAULT_FLEET_SETTINGS,
			cleanLayout: "projects",
			sections: { ...DEFAULT_FLEET_SETTINGS.sections, projects: [] },
		});
		useRecentSessionsStore.setState({ times: {}, began: {} });
		useOpenedFoldersStore.setState({ ids: [] });
		useTierCollapseStore.setState(useTierCollapseStore.getInitialState());
		useQueueRanks.setState({ ranks: new Map() });
		return prepareSidebarStory();
	},
} satisfies Meta<typeof LeavingStory>;

export default meta;
type Story = StoryObj<typeof meta>;

const row = (root: HTMLElement, id: string) =>
	root.querySelector<HTMLElement>(`[data-fleet-row="${id}"]`);
const rows = (root: HTMLElement) =>
	[...root.querySelectorAll<HTMLElement>("[data-fleet-row]")].map(
		({ dataset }) => dataset.fleetRow,
	);
const fading = (root: HTMLElement) =>
	[
		...root.querySelectorAll<HTMLElement>(
			"[data-fleet-leaving] [data-fleet-row]",
		),
	].map(({ dataset }) => dataset.fleetRow);
const change = (root: HTMLElement) =>
	userEvent.click(
		within(root).getByRole("button", { name: "Change statuses" }),
	);

const PLACES = [
	INVITES,
	CARDS,
	"totals",
	"labels",
	"dates",
	LAYOUT,
	"dark",
	"guide",
	"links",
];

/** Each row says its new status at once, where it was, and fades. */
export const NewStatusInTheOldPlace: Story = {
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(rows(canvasElement)).toEqual(PLACES));
		await change(canvasElement);
		await waitFor(() =>
			expect(fading(canvasElement)).toEqual([INVITES, CARDS, LAYOUT]),
		);
		await expect(rows(canvasElement)).toEqual(PLACES);
		await expect(row(canvasElement, CARDS)).toHaveTextContent("✅");
		await expect(row(canvasElement, INVITES)).toHaveTextContent("🏃");
		await expect(row(canvasElement, LAYOUT)).toHaveTextContent("🏃");
	},
};

/** Then it goes to its new place at full strength, or out of a list that hides its status. */
export const ThenItGoes: Story = {
	args: { lingerMs: 300 },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(rows(canvasElement)).toEqual(PLACES));
		await change(canvasElement);
		await waitFor(() => expect(fading(canvasElement)).toHaveLength(3));
		await waitFor(() =>
			expect(rows(canvasElement)).toEqual([
				"totals",
				"labels",
				"dates",
				CARDS,
				"dark",
				"guide",
				"links",
			]),
		);
		await expect(fading(canvasElement)).toEqual([]);
	},
};

/** The open session always shows, so one that keeps its place doesn't fade when the user answers it. */
export const OneThatStaysDoesntFade: Story = {
	args: { openId: INVITES },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(rows(canvasElement)).toEqual(PLACES));
		await change(canvasElement);
		await waitFor(() =>
			expect(row(canvasElement, INVITES)).toHaveTextContent("🏃"),
		);
		await expect(fading(canvasElement)).toEqual([CARDS, LAYOUT]);
	},
};

export const NothingGoesUnderThePointer: Story = {
	args: { lingerMs: 50, isHeld: true },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(rows(canvasElement)).toEqual(PLACES));
		await change(canvasElement);
		await waitFor(() =>
			expect(row(canvasElement, CARDS)).toHaveTextContent("✅"),
		);
		await new Promise((resolve) => setTimeout(resolve, 200));
		await expect(rows(canvasElement)).toEqual(PLACES);
	},
};

const copy = (root: HTMLElement, section: "recent" | "queue", id: string) =>
	root.querySelector<HTMLElement>(
		`[data-fleet-${section}-section] [data-fleet-row="${id}"]`,
	);
const isFading = (row: HTMLElement | null) =>
	Boolean(row?.closest("[data-fleet-leaving]"));

/** Queue's copy waits and fades with the project's row. Recent keeps its order, so its copy only says the new status. */
export const EveryCopySaysTheNewStatus: Story = {
	args: { lingerMs: 1_500 },
	beforeEach: () => {
		useFleetSettings.setState({
			sections: {
				...DEFAULT_FLEET_SETTINGS.sections,
				projects: ["recent", "queue"],
			},
		});
		useRecentSessionsStore.setState({ times: { [LAYOUT]: Date.now() } });
	},
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(copy(canvasElement, "queue", LAYOUT)).toBeVisible(),
		);
		await change(canvasElement);
		await waitFor(() =>
			expect(isFading(copy(canvasElement, "queue", LAYOUT))).toBe(true),
		);
		await expect(copy(canvasElement, "queue", LAYOUT)).toHaveTextContent("🏃");
		await expect(copy(canvasElement, "recent", LAYOUT)).toHaveTextContent("🏃");
		await expect(isFading(copy(canvasElement, "recent", LAYOUT))).toBe(false);
		await waitFor(
			() => expect(copy(canvasElement, "queue", LAYOUT)).toBeNull(),
			{ timeout: 3_000 },
		);
		await expect(copy(canvasElement, "recent", LAYOUT)).toHaveTextContent("🏃");
	},
};
