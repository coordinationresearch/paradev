import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { useMemo, useState } from "react";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import { showHeaderCounts } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/showHeaderCounts";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useCleanView } from "../../hooks/useCleanView";
import { useCommandHeldStore } from "../../utils/commandHeld";
import { FLEET_SIDEBAR_PANEL_CLASS } from "../../utils/flatShell";
import {
	type CleanLayout,
	DEFAULT_FLEET_SETTINGS,
	type SidebarSection,
	useFleetSettings,
} from "../../utils/fleetSettings";
import { idsOnGoneMacs, useGoneMacsStore } from "../../utils/goneMacs";
import { useHeldValue } from "../../utils/holdSidebar";
import { useNewWorkspaceOverlayStore } from "../../utils/newWorkspaceOverlay";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { useProjectNumbersStore } from "../../utils/projectNumbers";
import { FLEET_INACTIVE } from "../../utils/projectTiers";
import { useQueueRanks } from "../../utils/queueRows";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { useRowPlacesStore } from "../../utils/rowPlaces";
import { useTierCollapseStore } from "../../utils/tierCollapse";
import { FleetGlideList } from "../FleetGlideList";
import { FleetPinnedHeaders } from "../FleetPinnedHeaders";
import { FleetViewRow } from "../FleetViewRow";
import { FleetCleanList } from "./FleetCleanList";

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

const CARDS = "✋ 💳 Card retries ⏳ 2h";
const TAXES = "🏃 🧮 Tax rounding 🟢 25m";
const UPLOADS = "👀 🖼️ Image uploads ⏳ 1h";
const INVITES = "⭐ 🔥 🤝 Invites ⏳ 3h";
const PUSH = "✋ 🔔 Push permission ⏳ 4h";
const SHIPPED = "✅ 🚚 Ship dates ⏳ 6h";
const SEARCH = "🏃 🔎 Search 🟢 40m";
const PARKED = "💤 🌙 Night theme";
const ASLEEP = "🕒 📈 Traffic report 🟢 2h";
const PROJECTS = [
	project("Billing", "#3b82f6", {
		"✋ quick": [CARDS, "✋ 🧾 Invoice totals ⏳ 3h"],
		"👀 review": ["👀 📦 Shipping labels ⏳ 5h"],
		"✅ done": [SHIPPED],
		"🏃 running": [TAXES, "🏃 🔁 Webhook retries 🟢 20m"],
	}),
	project("Docs", "#f97316", {
		"🔥 grill": Array.from(
			{ length: 11 },
			(_, at) => `🔥 📚 Guide ${at + 1} ⏳ ${at + 6}h`,
		),
		"👀 review": [UPLOADS],
	}),
	project("Mobile", "#22c55e", {
		"📌 pinned": [INVITES, "⭐ 🏃 🧭 Invoices move 🟢 8m"],
		"✋ quick": [PUSH],
	}),
	project("Website", "#a855f7", {
		"🏃 running": [SEARCH],
		"🕒 scheduled": [ASLEEP],
		"💤 parked": [PARKED],
	}),
];

function CleanSidebar({ projects }: { projects: DashboardSidebarProject[] }) {
	const match = useMatchRoute()({ to: "/workspace/$workspaceId" });
	const openId = match === false ? null : match.workspaceId;
	const [isHeld, setHeld] = useState(false);
	const gone = useGoneMacsStore((state) => state.gone);
	const goneIds = useMemo(
		() =>
			idsOnGoneMacs(
				projects.flatMap(({ children }) =>
					getProjectChildrenWorkspaces(children),
				),
				gone,
			),
		[projects, gone],
	);
	const view = useCleanView({
		isEnabled: true,
		projects,
		pinnedWorkspaces: [],
		sessionChildren: [],
		openId,
		goneIds: useHeldValue(goneIds, isHeld),
	});
	return (
		<>
			<div className="flex justify-end px-2 pb-1">
				<FleetViewRow side="bottom" />
			</div>
			<div
				className="flex-1 overflow-y-auto"
				data-testid="scroller"
				onPointerEnter={() => setHeld(true)}
				onPointerLeave={() => setHeld(false)}
			>
				<FleetGlideList>
					{view ? (
						<FleetCleanList
							view={view}
							pinnedWorkspaces={[]}
							projects={projects}
							folders={projects}
							sessionWorkspaces={[]}
							isHeld={false}
							onWorkspaceHover={() => {}}
						/>
					) : (
						<p className="px-4">Everything</p>
					)}
				</FleetGlideList>
				<FleetPinnedHeaders
					projects={projects}
					pinnedWorkspaces={[]}
					sessionWorkspaces={[]}
					sessionChildren={[]}
					folders={projects}
					cleanView={view}
				/>
			</div>
		</>
	);
}

function CleanStory({
	projects,
	activeWorkspaceId = null,
}: {
	projects: DashboardSidebarProject[];
	activeWorkspaceId?: string | null;
}) {
	return (
		<div
			className={cn(FLEET_SIDEBAR_PANEL_CLASS, "flex h-[620px] w-72 flex-col")}
			data-workspace-selection-surface
		>
			<SidebarStoryFrame
				projects={projects}
				activeWorkspaceId={activeWorkspaceId}
			>
				<CleanSidebar projects={projects} />
			</SidebarStoryFrame>
		</div>
	);
}

const prepare = (cleanLayout: CleanLayout, shown?: SidebarSection[]) => () => {
	const { sections } = DEFAULT_FLEET_SETTINGS;
	useFleetSettings.setState({
		...DEFAULT_FLEET_SETTINGS,
		cleanLayout,
		sections: { ...sections, [cleanLayout]: shown ?? sections[cleanLayout] },
	});
	useRecentSessionsStore.setState({ times: {}, began: {} });
	useOpenedFoldersStore.setState({ ids: [] });
	useTierCollapseStore.setState(useTierCollapseStore.getInitialState());
	useQueueRanks.setState({ ranks: new Map() });
	return prepareSidebarStory();
};

const meta = {
	component: CleanStory,
	args: { projects: PROJECTS, activeWorkspaceId: CARDS },
} satisfies Meta<typeof CleanStory>;

export default meta;
type Story = StoryObj<typeof meta>;

const rows = (root: HTMLElement) =>
	[...root.querySelectorAll<HTMLElement>("[data-fleet-row]")].map(
		(row) => row.dataset.fleetRow,
	);
const listed = (root: HTMLElement) =>
	[...root.querySelectorAll<HTMLElement>("[data-fleet-clean-project]")].map(
		(card) => card.dataset.fleetCleanProject,
	);

const count = (root: HTMLElement, project: string, stage: string) => {
	const button = root.querySelector<HTMLElement>(
		`[data-fleet-clean-project="${project}"] button[data-fleet-stage="${stage}"]`,
	);
	if (!button) throw new Error(`${project} has no ${stage} to press`);
	return button;
};
const pressAll = () => userEvent.keyboard("{Meta>}{Alt>}[KeyE]{/Alt}{/Meta}");

/** Every project with its counts: what waits and Done show, the rest a press away. */
export const EveryProject: Story = {
	beforeEach: prepare("projects", []),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() =>
			expect(listed(canvasElement)).toEqual([
				"Billing",
				"Docs",
				"Mobile",
				"Website",
			]),
		);
		await expect(rows(canvasElement)).toContain(SHIPPED);
		await expect(rows(canvasElement)).not.toContain(UPLOADS);
		await expect(rows(canvasElement)).not.toContain(TAXES);
		await userEvent.click(
			await canvas.findByRole("button", { name: "Show 2 more" }),
		);
		await expect(rows(canvasElement)).toContain(UPLOADS);
		await canvas.findByRole("button", { name: "Show less" });
	},
};

/** The user's 2026-12-30 request: "I can't click to see running". */
export const ACountShowsItsStage: Story = {
	beforeEach: [prepare("projects", []), showHeaderCounts],
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(rows(canvasElement)).toContain(CARDS));
		const running = count(canvasElement, "Billing", "running");
		await expect(running).toHaveTextContent("🏃2");
		await expect(running).toHaveAttribute("aria-pressed", "false");
		const { top } = running.getBoundingClientRect();
		await userEvent.click(running);
		await waitFor(() => expect(rows(canvasElement)).toContain(TAXES));
		await expect(running).toHaveAttribute("aria-pressed", "true");
		await expect(running.getBoundingClientRect().top).toBe(top);
		await expect(rows(canvasElement)).not.toContain(SEARCH);

		await waitFor(() =>
			expect(canvasElement.querySelector("[data-fleet-gliding]")).toBeNull(),
		);
		const search = count(canvasElement, "Website", "running");
		search.scrollIntoView({ block: "nearest" });
		const before = search.getBoundingClientRect().top;
		await userEvent.click(search);
		await waitFor(() => expect(rows(canvasElement)).toContain(SEARCH));
		await expect(search.getBoundingClientRect().top).toBe(before);

		await userEvent.click(count(canvasElement, "Billing", "review"));
		await waitFor(() =>
			expect(rows(canvasElement)).not.toContain("👀 📦 Shipping labels ⏳ 5h"),
		);
	},
};

const INVOICES = "⭐ 🏃 🧭 Invoices move 🟢 8m";
const priorityCopies = (root: HTMLElement) =>
	[...root.querySelectorAll<HTMLElement>("[data-fleet-priority-row]")].map(
		(row) => row.dataset.fleetPriorityRow,
	);

/** "Why can't I see the running ones?" */
export const APriorityCountShowsItsStage: Story = {
	args: {
		projects: [
			...PROJECTS,
			project("Studio", "#ec4899", {
				"📌 pinned": Array.from(
					{ length: 10 },
					(_, at) => `⭐ ✋ 📚 Chapter ${at + 1} ⏳ ${at + 1}h`,
				),
			}),
		],
	},
	beforeEach: [prepare("projects", []), showHeaderCounts],
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(priorityCopies(canvasElement)).toHaveLength(10));
		const section = canvasElement.querySelector<HTMLElement>(
			"[data-fleet-priority-section]",
		);
		if (!section) throw new Error("Priority isn't drawn");
		const running = await within(section).findByRole("button", {
			name: "🏃1",
		});
		await expect(running).toHaveAttribute("aria-pressed", "false");
		await expect(priorityCopies(canvasElement)).not.toContain(INVOICES);
		// What waits on the user is listed nowhere else, so it has no switch.
		await expect(
			within(section).queryByRole("button", { name: /^✋/ }),
		).toBeNull();
		await userEvent.click(running);
		await waitFor(() =>
			expect(priorityCopies(canvasElement)).toContain(INVOICES),
		);
		await expect(running).toHaveAttribute("aria-pressed", "true");

		const name = within(section).getByRole("button", { name: "Priority" });
		await userEvent.click(name);
		await expect(name).toHaveAttribute("aria-expanded", "false");
		await userEvent.click(running);
		await expect(name).toHaveAttribute("aria-expanded", "true");
		await expect(running).toHaveAttribute("aria-pressed", "true");

		await userEvent.click(running);
		await waitFor(() =>
			expect(priorityCopies(canvasElement)).not.toContain(INVOICES),
		);
	},
};

/** With nothing else marked, its header stays to press. */
export const OnlyARunningSessionIsMarked: Story = {
	args: {
		projects: [project("Mobile", "#22c55e", { "📌 pinned": [INVOICES] })],
		activeWorkspaceId: null,
	},
	beforeEach: [prepare("projects", []), showHeaderCounts],
	play: async ({ canvasElement }) => {
		const name = await within(canvasElement).findByRole("button", {
			name: "Priority",
		});
		await expect(priorityCopies(canvasElement)).toEqual([]);
		await userEvent.click(within(name).getByRole("button", { name: "🏃1" }));
		await waitFor(() =>
			expect(priorityCopies(canvasElement)).toEqual([INVOICES]),
		);
	},
};

const PRS = "🚨 🏃 📝 PRs article edit 🟢 5m";

/** The user's 2027-01-01 report: an urgent session's own row had no mark. */
export const ARunningRowKeepsItsMark: Story = {
	args: {
		projects: [project("Mobile", "#22c55e", { "🏃 running": [PRS, INVOICES] })],
		activeWorkspaceId: PRS,
	},
	beforeEach: [prepare("projects", []), showHeaderCounts],
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(rows(canvasElement)).toContain(PRS));
		await userEvent.click(count(canvasElement, "Mobile", "running"));
		const marks = () =>
			[
				...canvasElement.querySelectorAll<HTMLElement>(
					'[data-fleet-clean-project="Mobile"] [data-fleet-row-mark]',
				),
			].map((mark) => mark.querySelector("svg")?.getAttribute("aria-label"));
		await waitFor(() => expect(marks()).toEqual(["Urgent", "Important"]));
	},
};

const header = (root: HTMLElement, project: string) => {
	const found = root.querySelector<HTMLElement>(
		`[data-fleet-project="${project}"]`,
	);
	if (!found) throw new Error(`${project} has no header`);
	return found;
};
const listedUnder = (root: HTMLElement, project: string) => {
	const card = root.querySelector<HTMLElement>(
		`[data-fleet-clean-project="${project}"]`,
	);
	return card ? rows(card) : [];
};

/** "These sections are not collapsible anymore?" */
export const TheNameClosesAProject: Story = {
	args: { activeWorkspaceId: null },
	beforeEach: [prepare("projects", []), showHeaderCounts],
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(rows(canvasElement)).toContain(CARDS));
		const before = listedUnder(canvasElement, "Billing");
		const billing = header(canvasElement, "Billing");
		await expect(billing).toHaveAttribute("aria-expanded", "true");
		await userEvent.click(billing);
		await waitFor(() =>
			expect(listedUnder(canvasElement, "Billing")).toEqual([]),
		);
		await expect(billing).toHaveAttribute("aria-expanded", "false");
		await expect(getComputedStyle(billing).opacity).toBe("1");
		await expect(rows(canvasElement)).toContain(PUSH);
		await userEvent.click(billing);
		await waitFor(() =>
			expect(listedUnder(canvasElement, "Billing")).toEqual(before),
		);

		await userEvent.click(billing);
		await waitFor(() =>
			expect(listedUnder(canvasElement, "Billing")).toEqual([]),
		);
		await userEvent.click(count(canvasElement, "Billing", "running"));
		await waitFor(() => expect(rows(canvasElement)).toContain(TAXES));
		await expect(listedUnder(canvasElement, "Billing")).toEqual(
			expect.arrayContaining(before),
		);
	},
};

export const TheNameOpensAProjectWithNoRow: Story = {
	beforeEach: prepare("projects", []),
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(listed(canvasElement)).toContain("Website"));
		const website = header(canvasElement, "Website");
		await expect(website).toHaveAttribute("aria-expanded", "false");
		await userEvent.click(website);
		await waitFor(() => expect(rows(canvasElement)).toContain(PARKED));
		await expect(rows(canvasElement)).toContain(SEARCH);
		await expect(rows(canvasElement)).not.toContain(TAXES);
		await userEvent.click(website);
		await waitFor(() => expect(rows(canvasElement)).not.toContain(PARKED));
		await pressAll();
		await waitFor(() => expect(rows(canvasElement)).toContain(TAXES));
		await expect(rows(canvasElement)).toContain(PARKED);
		await pressAll();
		await waitFor(() => expect(rows(canvasElement)).not.toContain(TAXES));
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

/** They go under every stage once the pointer is off the list, and back when their Mac answers. */
export const AGoneMacsRowsGoUnderTheProject: Story = {
	args: { projects: onGoneMac([CARDS]), activeWorkspaceId: null },
	beforeEach: [
		prepare("projects", []),
		() => () => useGoneMacsStore.setState({ gone: new Set() }),
	],
	play: async ({ canvasElement }) => {
		const others = [
			"✋ 🧾 Invoice totals ⏳ 3h",
			"👀 📦 Shipping labels ⏳ 5h",
			SHIPPED,
		];
		const billing = () => listedUnder(canvasElement, "Billing");
		await waitFor(() => expect(billing()).toEqual([CARDS, ...others]));
		const list = within(canvasElement).getByTestId("scroller");
		await userEvent.hover(list);
		useGoneMacsStore.setState({ gone: new Set(["gone-mac"]) });
		await new Promise((done) => requestAnimationFrame(done));
		await expect(billing()).toEqual([CARDS, ...others]);
		await userEvent.unhover(list);
		await waitFor(() => expect(billing()).toEqual([...others, CARDS]));
		useGoneMacsStore.setState({ gone: new Set() });
		await waitFor(() => expect(billing()).toEqual([CARDS, ...others]));
		useGoneMacsStore.setState({ gone: new Set(["gone-mac"]) });
		await waitFor(() => expect(billing()).toEqual([...others, CARDS]));
	},
};

/** The user is watching it run, so its row stays. */
export const TheOpenSessionRuns: Story = {
	args: { activeWorkspaceId: TAXES },
	beforeEach: prepare("projects", []),
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(rows(canvasElement)).toContain(TAXES));
		await expect(rows(canvasElement)).not.toContain(
			"🏃 🔁 Webhook retries 🟢 20m",
		);
		await userEvent.click(header(canvasElement, "Billing"));
		await waitFor(() =>
			expect(listedUnder(canvasElement, "Billing")).toEqual([TAXES]),
		);
	},
};

const rowsUnder = (root: HTMLElement, kind: string) => {
	const list = root.querySelector(`[data-fleet-kind="${kind}"]`)?.parentElement;
	return list ? rows(list) : [];
};
const kinds = (root: HTMLElement) =>
	[...root.querySelectorAll<HTMLElement>("[data-fleet-kind]")].map(
		(heading) => heading.textContent,
	);
const heading = async (root: HTMLElement, kind: string) => {
	await waitFor(() =>
		expect(root.querySelector(`[data-fleet-kind="${kind}"]`)).not.toBeNull(),
	);
	const button = root.querySelector<HTMLElement>(
		`[data-fleet-kind="${kind}"] [role="button"]`,
	);
	if (!button) throw new Error(`One list has no ${kind} heading`);
	return button;
};

/** A heading for each kind, each with its own first ten. */
export const OneList: Story = {
	beforeEach: prepare("list"),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await heading(canvasElement, "quick");
		await expect(listed(canvasElement)).toEqual([]);
		await expect(kinds(canvasElement)).toEqual([
			"✋Quick3",
			"🔥Grill11",
			"👀Review2",
			"✅Done1",
		]);
		await waitFor(() => expect(rows(canvasElement)).toHaveLength(17));
		await userEvent.click(
			await canvas.findByRole("button", { name: "Show 1 more" }),
		);
		await waitFor(() => expect(rows(canvasElement)).toHaveLength(18));
		await expect(rows(canvasElement)).toContain(SHIPPED);
		await expect(rows(canvasElement)).not.toContain(TAXES);
		await pressAll();
		await waitFor(() => expect(rows(canvasElement)).toContain(TAXES));
		await expect(rows(canvasElement)).toContain(PARKED);
		await expect(kinds(canvasElement).at(-1)).toBe("💤Parked1");
	},
};

export const AHeadingFolds: Story = {
	beforeEach: prepare("list"),
	play: async ({ canvasElement }) => {
		const grill = await heading(canvasElement, "grill");
		await expect(grill).toHaveAttribute("aria-expanded", "true");
		await userEvent.click(grill);
		await expect(grill).toHaveAttribute("aria-expanded", "false");
		await waitFor(() =>
			expect(useRowPlacesStore.getState().copies.queue).toEqual([
				...rowsUnder(canvasElement, "quick"),
				...rowsUnder(canvasElement, "review"),
				SHIPPED,
			]),
		);
		await expect(grill).toHaveTextContent("Grill11");
		await userEvent.click(await heading(canvasElement, "quick"));
		await waitFor(() =>
			expect(useProjectNumbersStore.getState().rows.queue[0]).toBe(
				rowsUnder(canvasElement, "review")[0],
			),
		);
	},
};

/** The one the user is watching keeps its row, under a heading that counts nothing. */
export const TheOpenSessionRunsInOneList: Story = {
	args: { activeWorkspaceId: TAXES },
	beforeEach: prepare("list"),
	play: async ({ canvasElement }) => {
		await heading(canvasElement, "running");
		await expect(kinds(canvasElement).at(-1)).toBe("🏃Running");
		await expect(rowsUnder(canvasElement, "running")).toEqual([TAXES]);
		const running = await heading(canvasElement, "running");
		await userEvent.click(running);
		await waitFor(() => expect(running).toHaveAttribute("data-fleet-open"));
	},
};

const copies = (root: HTMLElement, section: "recent" | "queue") =>
	[
		...root.querySelectorAll<HTMLElement>(
			`[data-fleet-${section}-section] [data-fleet-row]`,
		),
	].map((row) => row.dataset.fleetRow);

/** Queue has what waits from every project, over the projects. */
export const QueueIsInByProject: Story = {
	args: { activeWorkspaceId: TAXES },
	beforeEach: () => {
		const cleanup = prepare("projects")();
		useRecentSessionsStore.setState({ times: { [TAXES]: Date.now() } });
		return cleanup;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByText("Queue");
		await expect(listed(canvasElement)).toHaveLength(4);
		await expect(copies(canvasElement, "queue")).toHaveLength(5);
		await expect(copies(canvasElement, "queue")).toContain(CARDS);
		// Its project has the open one, and Priority the marked one.
		await expect(copies(canvasElement, "queue")).not.toContain(TAXES);
		await expect(copies(canvasElement, "queue")).not.toContain(INVITES);

		await userEvent.click(await canvas.findByRole("button", { name: "View" }));
		const page = within(canvasElement.ownerDocument.body);
		// The section's own header is a button with the same name.
		const picks = within(await page.findByRole("group", { name: "Sections" }));
		const queue = picks.getByRole("button", { name: "Queue" });
		const recent = picks.getByRole("button", { name: "Recent" });
		await expect(queue).toHaveAttribute("aria-pressed", "true");
		await expect(recent).toHaveAttribute("aria-pressed", "false");
		await userEvent.click(recent);
		await waitFor(() =>
			expect(copies(canvasElement, "recent")).toContain(TAXES),
		);
		await userEvent.click(queue);
		await waitFor(() => expect(copies(canvasElement, "queue")).toEqual([]));

		await userEvent.click(page.getByRole("radio", { name: "One list" }));
		await heading(canvasElement, "quick");
		await expect(copies(canvasElement, "recent")).toEqual([]);
		await expect(queue).toBeDisabled();
		await userEvent.click(page.getByRole("radio", { name: "By project" }));
		await waitFor(() =>
			expect(copies(canvasElement, "recent")).toContain(TAXES),
		);
	},
};

export const TheViewPopoverPicksTheList: Story = {
	beforeEach: prepare("projects", []),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("button", { name: "View" }));
		const page = within(canvasElement.ownerDocument.body);
		await expect(
			await page.findByRole("radio", { name: "By project" }),
		).toBeChecked();
		await userEvent.click(page.getByRole("button", { name: "Running" }));
		await waitFor(() => expect(rows(canvasElement)).toContain(SEARCH));
		await expect(rows(canvasElement)).toContain(TAXES);
		await expect(rows(canvasElement)).not.toContain(ASLEEP);
		await userEvent.click(page.getByRole("button", { name: "Scheduled" }));
		await waitFor(() => expect(rows(canvasElement)).toContain(ASLEEP));
		await userEvent.click(page.getByRole("button", { name: "Parked" }));
		await waitFor(() => expect(rows(canvasElement)).toContain(PARKED));
		await expect(count(canvasElement, "Website", "later")).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		await userEvent.click(page.getByRole("radio", { name: "One list" }));
		await heading(canvasElement, "quick");
		await userEvent.keyboard("{ArrowRight}");
		await canvas.findByText("Everything");
		await expect(page.getByRole("button", { name: "Running" })).toBeDisabled();
		const button = canvas.getByRole("button", { name: "View" });
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(page.queryByRole("radio")).toBeNull());
		await expect(button).toHaveFocus();
		// Opened again, no view has the focus ring until a key moves to the picked one.
		await userEvent.click(button);
		const all = await page.findByRole("radio", { name: "All" });
		await expect(all).toBeChecked();
		await waitFor(() => expect(page.getByRole("dialog")).toHaveFocus());
		await userEvent.tab();
		await expect(all).toHaveFocus();
	},
};

export const NothingWaits: Story = {
	args: {
		projects: [project("Website", "#a855f7", { "🏃 running": [TAXES] })],
		activeWorkspaceId: null,
	},
	beforeEach: prepare("projects", []),
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(listed(canvasElement)).toEqual(["Website"]));
		await expect(rows(canvasElement)).toEqual([]);
	},
};

/** "Can we not show this top part by default maybe unless the user is hovering over the header?" */
export const CountsShowOnlyOnTheirHeader: Story = {
	beforeEach: prepare("projects", []),
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(listed(canvasElement)).toContain("Website"));
		const billing = count(canvasElement, "Billing", "running");
		const website = count(canvasElement, "Website", "running");
		await expect(billing).not.toBeVisible();
		await expect(website).not.toBeVisible();
		await userEvent.keyboard("{Tab}");
		canvasElement
			.querySelector<HTMLElement>('[data-fleet-project="Billing"]')
			?.focus();
		await waitFor(() => expect(billing).toBeVisible());
		await expect(website).not.toBeVisible();
		billing.focus();
		await expect(billing).toBeVisible();
		const counts = billing.closest<HTMLElement>("[data-fleet-counts]");
		await waitFor(() => expect(counts?.getAnimations()).toHaveLength(0));
		const width = counts?.offsetWidth;
		billing.blur();
		const fading = counts?.getAnimations() ?? [];
		await expect(
			fading.map((fade) => (fade as CSSTransition).transitionProperty),
		).toContain("opacity");
		for (const fade of fading) {
			fade.pause();
			fade.currentTime = 50;
		}
		await expect(counts?.offsetWidth).toBe(width);
		const halfway = Number(counts && getComputedStyle(counts).opacity);
		await expect(halfway).toBeGreaterThan(0);
		await expect(halfway).toBeLessThan(1);
		for (const fade of fading) fade.play();
		await waitFor(() => expect(billing).not.toBeVisible());
		await expect(counts?.offsetWidth).toBe(0);
	},
};

const readyForNew = () => {
	const { setAvailable, close } = useNewWorkspaceOverlayStore.getState();
	setAvailable(true);
	return () => {
		close();
		setAvailable(false);
		useNewWorkspaceDraftStore.getState().resetDraft();
	};
};

/** "Would be nice to ad a "+" and/or right click to start a session for a particular project" */
export const AProjectStartsASession: Story = {
	beforeEach: [prepare("projects", []), readyForNew],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const overlay = () => useNewWorkspaceOverlayStore.getState();
		await waitFor(() => expect(listed(canvasElement)).toContain("Docs"));
		const before = listedUnder(canvasElement, "Docs");
		const plus = canvas.getByLabelText("New workspace in Docs");
		await expect(plus).not.toBeVisible();
		await expect(plus.parentElement?.offsetWidth).toBe(0);
		await userEvent.keyboard("{Tab}");
		header(canvasElement, "Docs").focus();
		await waitFor(() => expect(plus).toBeVisible());

		const typing = canvas.getByRole("button", { name: "View" });
		typing.focus();
		await userEvent.click(plus);
		await expect(overlay().intent?.projectId).toBe("Docs");
		await expect(overlay().returnFocus).toBe(typing);
		await expect(listedUnder(canvasElement, "Docs")).toEqual(before);
		overlay().close();

		await userEvent.pointer({
			keys: "[MouseRight]",
			target: header(canvasElement, "Mobile"),
		});
		const page = within(canvasElement.ownerDocument.body);
		await userEvent.click(
			await page.findByRole("menuitem", { name: "New workspace" }),
		);
		await waitFor(() => expect(overlay().intent?.projectId).toBe("Mobile"));
		await expect(overlay().returnFocus).toBe(typing);
		await expect(page.queryByRole("menu")).toBeNull();
		await expect(rows(canvasElement)).toContain(PUSH);
	},
};

const BUSY = {
	"✋ quick": 9,
	"🔥 grill": 5,
	"🔍 peek": 1,
	"👀 review": 46,
	"✅ done": 6,
	"🏃 running": 6,
	"🕒 scheduled": 1,
};
const busy = (name: string) =>
	project(
		name,
		"#3b82f6",
		Object.fromEntries(
			Object.entries(BUSY).map(([folder, length]) => [
				folder,
				Array.from(
					{ length },
					(_, at) => `${folder.split(" ")[0]} 📚 ${name} ${folder} ${at} ⏳ 3h`,
				),
			]),
		),
	);

/** All seven counts and the "+" leave the name 48px, or all of it when it's shorter. */
export const ABusyHeaderKeepsItsName: Story = {
	args: {
		projects: [busy("Fleet"), busy("WeightliftingApp")],
		activeWorkspaceId: null,
	},
	beforeEach: [prepare("projects", []), showHeaderCounts],
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(listed(canvasElement)).toContain("Fleet"));
		for (const id of ["Fleet", "WeightliftingApp"]) {
			const row = header(canvasElement, id);
			const name = within(row).getByText(id);
			await expect(name.clientWidth).toBeGreaterThanOrEqual(
				Math.min(48, name.scrollWidth),
			);
			const counts = row.querySelector<HTMLElement>("[data-fleet-counts]");
			await expect(counts?.children).toHaveLength(7);
			await expect(counts?.scrollHeight).toBe(counts?.clientHeight);
		}
	},
};

const [, DOCS, MOBILE, WEBSITE] = PROJECTS as [
	DashboardSidebarProject,
	DashboardSidebarProject,
	DashboardSidebarProject,
	DashboardSidebarProject,
];
const MOVED = [
	project("Billing", "#3b82f6", {
		"✋ quick": ["✋ 🧾 Invoice totals ⏳ 3h"],
		"👀 review": ["👀 📦 Shipping labels ⏳ 5h", CARDS],
		"✅ done": [SHIPPED],
		"🏃 running": [TAXES, "🏃 🔁 Webhook retries 🟢 20m"],
	}),
	MOBILE,
	DOCS,
	WEBSITE,
];

const topOf = (element: Element) => element.getBoundingClientRect().top;

/** A session changes stage and a project passes another: each part leaves from where it was and ends in its place. */
export const RowsGlideToTheirNewPlaces: Story = {
	args: { activeWorkspaceId: null },
	beforeEach: prepare("projects", []),
	render: (args) => {
		const [hasMoved, setHasMoved] = useState(false);
		return (
			<>
				<button type="button" onClick={() => setHasMoved(!hasMoved)}>
					Move
				</button>
				<CleanStory {...args} projects={hasMoved ? MOVED : PROJECTS} />
			</>
		);
	},
	play: async ({ canvasElement }) => {
		const row = () => {
			const found = [
				...canvasElement.querySelectorAll("[data-fleet-row]"),
			].find((element) => element.getAttribute("data-fleet-row") === CARDS);
			if (!found) throw new Error("Card retries has no row");
			return found;
		};
		const heading = () => {
			const found = canvasElement.querySelector(
				'[data-fleet-project="Mobile"]',
			);
			if (!found) throw new Error("Mobile has no heading");
			return found;
		};
		await waitFor(() =>
			expect(listed(canvasElement)).toEqual([
				"Billing",
				"Docs",
				"Mobile",
				"Website",
			]),
		);
		const from = [topOf(row()), topOf(heading())];
		const firstDrawn = new Promise<number[]>((resolve) => {
			const changes = new MutationObserver(() => {
				if (listed(canvasElement)[1] !== "Mobile") return;
				changes.disconnect();
				resolve([topOf(row()), topOf(heading())]);
			});
			changes.observe(canvasElement, { childList: true, subtree: true });
		});
		within(canvasElement).getByRole("button", { name: "Move" }).click();
		const drawn = await firstDrawn;
		await expect(Math.abs(drawn[0] - from[0])).toBeLessThan(2);
		await expect(Math.abs(drawn[1] - from[1])).toBeLessThan(2);
		await waitFor(() =>
			expect(canvasElement.querySelector("[data-fleet-gliding]")).toBeNull(),
		);
		await expect(topOf(row())).toBeGreaterThan(from[0] + 20);
		await expect(topOf(heading())).toBeLessThan(from[1] - 100);
	},
};

/** Enough waiting rows to scroll, and a project with only folded ones in the middle. */
const LONG = [
	...PROJECTS.slice(0, 3).map((item) =>
		item.id === "Billing" ? { ...item, groupId: FLEET_INACTIVE } : item,
	),
	project("Quiet", "#94a3b8", { "🏃 running": ["🏃 🧪 Load test 🟢 5m"] }),
	...["Status", "Imports", "Exports", "Admin", "Limits", "Notes"].map(
		(name, at) =>
			project(name, "#ef4444", {
				"✋ quick": Array.from(
					{ length: 4 },
					(_, row) => `✋ 🧾 ${name} ${row + 1} ⏳ ${at + row + 1}h`,
				),
				"🏃 running": [`🏃 🔁 ${name} sync 🟢 9m`],
			}),
	),
];

const pins = (root: HTMLElement) =>
	[
		...root.querySelectorAll<HTMLElement>(
			"[data-fleet-pinned-project], [data-fleet-pinned-section]",
		),
	].map(
		(pin) => pin.dataset.fleetPinnedProject ?? pin.dataset.fleetPinnedSection,
	);

async function scrollTo(root: HTMLElement, top: number) {
	within(root).getByTestId("scroller").scrollTop = top;
	await new Promise<void>((resolve) =>
		requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
	);
}

/** Where a header draws its icon, name and counts, from its own left edge. */
const places = (header: HTMLElement) => {
	const { left } = header.getBoundingClientRect();
	const name = [...header.querySelectorAll<HTMLElement>(".truncate")].at(-1);
	const stages = [
		...(header.querySelector<HTMLElement>("[title]")?.children ?? []),
	];
	return [name, ...stages].map((part) => {
		if (!part) throw new Error("The header has no name");
		const box = part.getBoundingClientRect();
		return [
			Math.round(box.left - left),
			getComputedStyle(part).opacity,
			part.textContent,
		];
	});
};

/** The user looked for the switch in By project and it wasn't there. */
export const HeadersStickInByProject: Story = {
	args: { projects: LONG, activeWorkspaceId: null },
	beforeEach: [prepare("projects", []), showHeaderCounts],
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(listed(canvasElement)).toContain("Notes"));
		await scrollTo(canvasElement, 500);
		await expect(pins(canvasElement)).toEqual([]);

		const page = within(canvasElement.ownerDocument.body);
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "View" }),
		);
		const toggle = await page.findByRole("switch", { name: "Sticky headers" });
		await expect(toggle).not.toBeChecked();
		await userEvent.click(toggle);
		await waitFor(() => expect(pins(canvasElement)).toContain("Billing"));
		await expect(pins(canvasElement)).toContain("priority");
		await expect(pins(canvasElement)).toContain("Notes");
		// Its header is a faint line with nothing under it.
		await expect(pins(canvasElement)).not.toContain("Quiet");

		const pin = canvasElement.querySelector<HTMLElement>(
			'[data-fleet-pinned-project="Billing"]',
		);
		const row = canvasElement.querySelector<HTMLElement>(
			'[data-fleet-project="Billing"]',
		);
		if (!pin || !row) throw new Error("Billing isn't drawn twice");
		await expect(places(pin)).toEqual(places(row));
		await expect(pin.offsetHeight).toBe(row.offsetHeight);
		await expect(getComputedStyle(pin).font).toBe(getComputedStyle(row).font);
		await expect(getComputedStyle(pin).opacity).toBe("1");

		await userEvent.click(pin);
		await waitFor(() => expect(pins(canvasElement)).not.toContain("Billing"));
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "View" }),
		);
		await userEvent.click(
			await page.findByRole("switch", { name: "Sticky headers" }),
		);
		await waitFor(() => expect(pins(canvasElement)).toEqual([]));
	},
};

export const HeadersStickInOneList: Story = {
	args: { projects: LONG, activeWorkspaceId: null },
	beforeEach: prepare("list"),
	play: async ({ canvasElement }) => {
		const page = within(canvasElement.ownerDocument.body);
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "View" }),
		);
		await userEvent.click(
			await page.findByRole("switch", { name: "Sticky headers" }),
		);
		await scrollTo(canvasElement, 400);
		await waitFor(() =>
			expect(pins(canvasElement).slice(0, 2)).toEqual(["priority", "quick"]),
		);
		const pin = canvasElement.querySelector<HTMLElement>(
			'[data-fleet-pinned-section="quick"]',
		);
		await expect(pin).toHaveTextContent(
			(await heading(canvasElement, "quick")).textContent ?? "",
		);
		// The copy can be the only one in view, so it has the queue's number too.
		useProjectNumbersStore.setState({ ids: [null, null, "queue"] });
		useCommandHeldStore.setState({ isHeld: true });
		await waitFor(() =>
			expect(pin?.querySelector('[data-fleet-number="3"]')).not.toBeNull(),
		);
		useCommandHeldStore.setState({ isHeld: false });
	},
};
