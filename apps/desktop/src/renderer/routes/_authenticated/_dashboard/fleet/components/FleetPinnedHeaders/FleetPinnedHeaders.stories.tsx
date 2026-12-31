import type { Meta, StoryObj } from "@storybook/react-vite";
import { OverflowFadeContainer } from "@superset/ui/overflow-fade-container";
import { cn } from "@superset/ui/utils";
import { useState } from "react";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { dragWithMouse } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/dragWithMouse";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarLanesStoryContent } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarLanesStory/components/SidebarLanesStoryContent";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import { showHeaderCounts } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/showHeaderCounts";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { expect, fireEvent, userEvent, waitFor, within } from "storybook/test";
import { useCommandHeldStore } from "../../utils/commandHeld";
import { FLEET_SIDEBAR_PANEL_CLASS } from "../../utils/flatShell";
import { useFleetSettings } from "../../utils/fleetSettings";
import { scrollUnderPins } from "../../utils/pinnedHeaders";
import { useProjectNumbersStore } from "../../utils/projectNumbers";
import { FLEET_INACTIVE, orderProjectsByTier } from "../../utils/projectTiers";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { FLEET_PROJECT_ROW_HEIGHT } from "../../utils/sidebarLayout";
import { useTierCollapseStore } from "../../utils/tierCollapse";
import { FleetPrioritySection } from "../FleetPrioritySection";
import { FleetQueueSection } from "../FleetQueueSection";
import { FleetRecentSection } from "../FleetRecentSection";
import { FleetViewRow } from "../FleetViewRow";
import { FleetPinnedHeaders } from "./FleetPinnedHeaders";

/** The Sessions header, which is always in the list, takes its part of the limit. */
const SECTION_HEIGHT = 22;
const DATE = new Date("2026-12-01T09:00:00.000Z");
const COLORS = ["#3b82f6", "#f97316", "#22c55e", "#a855f7", "#ef4444"];
const TOPICS = [
	"🧾 Invoice totals",
	"🔁 Webhook retries",
	"🧮 Tax rounding",
	"📦 Shipping labels",
	"🔎 Search filters",
	"🖼️ Image uploads",
];

function project(
	name: string,
	index: number,
	overrides: Partial<DashboardSidebarProject> = {},
): DashboardSidebarProject {
	const id = `project-${index}`;
	const folder = (stage: string, topics: string[]) => ({
		type: "section" as const,
		section: {
			id: `${id}-${stage}`,
			projectId: id,
			name: stage,
			createdAt: DATE,
			isCollapsed: false,
			tabOrder: 0,
			color: null,
			workspaces: topics.map((topic) =>
				storyWorkspace({
					id: `${id}-${stage}-${topic}`,
					projectId: id,
					name: `${stage.split(" ")[0]} ${topic} ⏳ 2h`,
				}),
			),
		},
	});
	return {
		id,
		name,
		githubOwner: "acme",
		githubRepoName: id,
		iconUrl: null,
		color: COLORS[index % COLORS.length] ?? null,
		createdAt: DATE,
		updatedAt: DATE,
		isCollapsed: false,
		groupId: null,
		children: [
			folder("✋ quick", TOPICS.slice(0, 1 + (index % 2))),
			folder("👀 review", TOPICS.slice(2, 4)),
			folder("🏃 running", TOPICS.slice(1, 3 + (index % 3))),
		],
		...overrides,
	};
}

const PROJECTS = [
	"Billing service",
	"Documentation site",
	"Mobile app",
	"Design tokens",
	"Search index",
	"Email templates",
].map((name, index) => project(name, index, { isCollapsed: index === 3 }));

const MANY = [
	...PROJECTS,
	...[
		"Status page",
		"Import tools",
		"Data exports",
		"Admin console",
		"Rate limits",
		"Release notes",
		"Load tests",
		"Partner portal",
	].map((name, index) => project(name, PROJECTS.length + index)),
	project("Old prototype", 90, {
		groupId: FLEET_INACTIVE,
		isCollapsed: true,
	}),
];

/** Two sessions marked, one in each of the first two projects. */
const MARKED = PROJECTS.map((item, index) => {
	const [first, ...rest] = item.children;
	if (index > 1 || first?.type !== "section") return item;
	const row = storyWorkspace({
		id: `marked-${index}`,
		projectId: item.id,
		name:
			index === 0 ? "🚨 ✋ 🎄 Holiday cards ⏳ 8h" : "⭐ ✋ 🧭 Invoices ⏳ 1h",
	});
	const section = {
		...first.section,
		workspaces: [row, ...first.section.workspaces],
	};
	return { ...item, children: [{ ...first, section }, ...rest] };
});

const SESSIONS = TOPICS.map((topic, index) =>
	storyWorkspace({
		id: `session-${topic}`,
		projectId: null,
		name: `${["✋", "🏃", "🏃"][index] ?? ""} ${topic}`.trim(),
	}),
);

function PinnedHeadersStory({
	projects: initialProjects,
	sessions = [],
	isDragDisabled = false,
	hasRecentAndQueue = false,
	hasViewRow = false,
}: {
	projects: DashboardSidebarProject[];
	sessions?: typeof SESSIONS;
	isDragDisabled?: boolean;
	hasRecentAndQueue?: boolean;
	hasViewRow?: boolean;
}) {
	const [projects, setProjects] = useState(initialProjects);
	const sessionChildren = sessions.map((workspace) => ({
		type: "workspace" as const,
		workspace,
	}));
	return (
		<div
			className={cn(FLEET_SIDEBAR_PANEL_CLASS, "flex h-[640px] w-72 flex-col")}
			data-workspace-selection-surface
		>
			<SidebarStoryFrame
				projects={projects}
				isDragDisabled={isDragDisabled}
				onReorderProjects={(order, moved) =>
					setProjects((current) => {
						const byId = new Map(current.map((item) => [item.id, item]));
						const next = order.flatMap((id) => byId.get(id) ?? []);
						return orderProjectsByTier(
							next.map((item) =>
								item.id === moved.projectId
									? { ...item, groupId: moved.groupId }
									: item,
							),
							[],
						);
					})
				}
			>
				{hasViewRow && (
					<div className="flex justify-end px-2 pb-1">
						<FleetViewRow side="bottom" />
					</div>
				)}
				<div className="h-1" />
				<OverflowFadeContainer
					fadeEdges={["top", "bottom"]}
					className="flex-1 overflow-y-auto hide-scrollbar"
					data-testid="scroller"
				>
					<FleetPrioritySection
						pinnedWorkspaces={[]}
						projects={projects}
						folders={projects}
						sessionWorkspaces={sessions}
						isHeld={false}
						onWorkspaceHover={() => {}}
					/>
					{hasRecentAndQueue && (
						<>
							<FleetRecentSection
								pinnedWorkspaces={[]}
								projects={projects}
								folders={projects}
								sessionWorkspaces={sessions}
								onWorkspaceHover={() => {}}
							/>
							<FleetQueueSection
								pinnedWorkspaces={[]}
								projects={projects}
								folders={projects}
								sessionWorkspaces={sessions}
								isHeld={false}
								onWorkspaceHover={() => {}}
							/>
						</>
					)}
					<SidebarLanesStoryContent
						isCollapsed={false}
						orderedGroups={projects}
						displayedGroups={projects}
						displayedHiddenProjects={[]}
						displayedPinnedWorkspaces={[]}
						displayedSessionWorkspaces={sessions}
						sessionChildren={sessionChildren}
						workspaceShortcutLabels={new Map()}
						sortMode="manual"
						hostFilter="all"
						projectFilterQuery=""
						isFilterActive={false}
						hasNoMatches={false}
						isProjectDragDisabled={isDragDisabled}
						onSortModeChange={() => {}}
						onHostFilterChange={() => {}}
						onProjectFilterQueryChange={() => {}}
						onShowHiddenProject={() => {}}
						onWorkspaceHover={() => {}}
						onToggleProjectCollapsed={(projectId) =>
							setProjects((current) =>
								current.map((item) =>
									item.id === projectId
										? { ...item, isCollapsed: !item.isCollapsed }
										: item,
								),
							)
						}
						onDeleteSection={() => {}}
						onRenameSection={() => {}}
						onToggleSectionCollapsed={() => {}}
					/>
					<FleetPinnedHeaders
						projects={projects}
						pinnedWorkspaces={[]}
						sessionWorkspaces={sessions}
						sessionChildren={sessionChildren}
						folders={projects}
						cleanView={null}
					/>
				</OverflowFadeContainer>
			</SidebarStoryFrame>
		</div>
	);
}

const meta = {
	component: PinnedHeadersStory,
	beforeEach: () => {
		const settings = useFleetSettings.getState();
		useFleetSettings.setState({ sticksHeaders: true, isClean: false });
		const cleanUp = prepareSidebarStory();
		return () => {
			cleanUp();
			useFleetSettings.setState(settings);
		};
	},
	args: { projects: PROJECTS },
} satisfies Meta<typeof PinnedHeadersStory>;

export default meta;
type Story = StoryObj<typeof meta>;

const scrollerOf = (canvasElement: HTMLElement) =>
	within(canvasElement).getByTestId("scroller");

const pinnedRows = (canvasElement: HTMLElement) => [
	...canvasElement.querySelectorAll<HTMLElement>("[data-fleet-pinned-project]"),
];

const pinnedSections = (canvasElement: HTMLElement) => [
	...canvasElement.querySelectorAll<HTMLElement>("[data-fleet-pinned-section]"),
];

const sectionInList = (canvasElement: HTMLElement, id: string) => {
	const header = canvasElement.querySelector<HTMLElement>(
		`[data-fleet-section="${id}"]`,
	);
	if (!header) throw new Error(`${id} is not in the list.`);
	return header;
};

const rowInList = (canvasElement: HTMLElement, id: string) => {
	const row = canvasElement.querySelector<HTMLElement>(
		`[data-fleet-project="${id}"]`,
	);
	if (!row) throw new Error(`${id} is not in the list.`);
	return row;
};

const topOf = (element: Element) => element.getBoundingClientRect().top;

/** Every pinned copy covers its slot, and its row in the list is out of sight. */
function expectNoRowTwice(canvasElement: HTMLElement) {
	const view = scrollerOf(canvasElement).getBoundingClientRect();
	const pinned = [
		...pinnedRows(canvasElement).map((pin) => ({
			pin,
			row: rowInList(canvasElement, pin.dataset.fleetPinnedProject ?? ""),
		})),
		...pinnedSections(canvasElement).map((pin) => ({
			pin,
			row: sectionInList(canvasElement, pin.dataset.fleetPinnedSection ?? ""),
		})),
	];
	for (const { pin, row } of pinned) {
		const top = topOf(row);
		const slot = topOf(pin);
		const isTopGroup = slot < view.top + view.height / 2;
		if (isTopGroup) expect(top).toBeLessThanOrEqual(slot + 1);
		else expect(top).toBeGreaterThanOrEqual(slot - 1);
	}
}

/** Scrolls and waits for the scroll event's own frame. */
async function scrollTo(canvasElement: HTMLElement, top: number) {
	scrollerOf(canvasElement).scrollTop = top;
	await new Promise<void>((resolve) =>
		requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
	);
}

export const AtTheTopOfTheList: Story = {
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(
				pinnedRows(canvasElement).map((row) => row.dataset.fleetPinnedProject),
			).toEqual(["project-3", "project-4", "project-5"]),
		);
	},
};

/** Off until the user turns it on in the View popover. */
export const NothingSticksUntilTheSwitchIsOn: Story = {
	args: { projects: MANY, sessions: SESSIONS, hasViewRow: true },
	beforeEach: () => {
		const { sticksHeaders } = useFleetSettings.getInitialState();
		useFleetSettings.setState({ sticksHeaders, isClean: false });
	},
	play: async ({ canvasElement }) => {
		const scroller = scrollerOf(canvasElement);
		const pins = () => [
			...pinnedRows(canvasElement),
			...pinnedSections(canvasElement),
		];
		await scrollTo(canvasElement, 1100);
		await expect(pins()).toHaveLength(0);
		await expect(scroller.style.clipPath).toBe("");

		const row = rowInList(canvasElement, "project-3");
		scrollUnderPins(row);
		await waitFor(
			() => expect(topOf(row) - topOf(scroller)).toBeCloseTo(24, 0),
			{ timeout: 3000 },
		);

		const page = within(canvasElement.ownerDocument.body);
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "View" }),
		);
		const toggle = await page.findByRole("switch", { name: "Sticky headers" });
		await expect(toggle).not.toBeChecked();
		await userEvent.click(toggle);
		await waitFor(() => expect(pins()).not.toHaveLength(0));
		expectNoRowTwice(canvasElement);
		await userEvent.click(toggle);
		await waitFor(() => expect(pins()).toHaveLength(0));
		await expect(scroller.style.clipPath).toBe("");
	},
};

export const AQuietProjectPinsOnlyOnceItWakes: Story = {
	args: {
		projects: PROJECTS.map((item, index) =>
			index === 4 ? { ...item, children: [] } : item,
		),
	},
	play: async ({ canvasElement }) => {
		const pinned = () =>
			pinnedRows(canvasElement).map((row) => row.dataset.fleetPinnedProject);
		await waitFor(() => expect(pinned()).toEqual(["project-3", "project-5"]));
		// What waking changes in the page. Nothing scrolls and nothing changes size.
		rowInList(canvasElement, "project-4")
			.querySelector("[data-fleet-quiet]")
			?.removeAttribute("data-fleet-quiet");
		await waitFor(() =>
			expect(pinned()).toEqual(["project-3", "project-4", "project-5"]),
		);
	},
};

export const HeadersAboveAndBelow: Story = {
	play: async ({ canvasElement }) => {
		const scroller = scrollerOf(canvasElement);
		const end = scroller.scrollHeight - scroller.clientHeight;
		for (let top = 0; top <= end; top += 9) {
			await scrollTo(canvasElement, top);
			expectNoRowTwice(canvasElement);
		}
		await scrollTo(canvasElement, 420);
		const view = scroller.getBoundingClientRect();
		const [first] = pinnedRows(canvasElement);
		await expect(first).toHaveTextContent("Billing service");
		await expect(first).toHaveTextContent("✋1👀2🏃2");
		await expect(first && topOf(first)).toBe(view.top);
	},
};

export const PastAThirdOfTheSidebar: Story = {
	args: { projects: MANY },
	play: async ({ canvasElement }) => {
		await scrollTo(canvasElement, 1200);
		await expect(pinnedRows(canvasElement)).toHaveLength(
			Math.floor((640 / 3 - SECTION_HEIGHT) / FLEET_PROJECT_ROW_HEIGHT),
		);
		expectNoRowTwice(canvasElement);
	},
};

export const PriorityAndSessionsStayInView: Story = {
	args: { projects: MARKED, sessions: SESSIONS },
	play: async ({ canvasElement }) => {
		const scroller = scrollerOf(canvasElement);
		const labels = () =>
			pinnedSections(canvasElement).map((pin) => pin.textContent);
		await waitFor(() => expect(labels()).toEqual(["Sessions✋1🏃2"]));
		const end = scroller.scrollHeight - scroller.clientHeight;
		for (let top = 0; top <= end; top += 9) {
			await scrollTo(canvasElement, top);
			expectNoRowTwice(canvasElement);
		}
		await scrollTo(canvasElement, 420);
		await expect(labels()).toEqual(["Priority✋2", "Sessions✋1🏃2"]);
		const [priority, sessions] = pinnedSections(canvasElement);
		if (!priority || !sessions) throw new Error("A section is not pinned.");
		const view = scroller.getBoundingClientRect();
		await expect(topOf(priority)).toBe(view.top);
		await expect(sessions.getBoundingClientRect().bottom).toBe(view.bottom);
		await expect(priority.offsetHeight).toBe(
			sectionInList(canvasElement, "priority").offsetHeight,
		);
		const project = pinnedRows(canvasElement)[0];
		if (!project) throw new Error("No project is pinned.");
		for (const section of [priority, sessions]) {
			const [mine, its] = [section, project].map((row) => {
				const { fontSize, fontWeight, color, backgroundColor, textTransform } =
					getComputedStyle(row);
				const { left, width, height } = row.getBoundingClientRect();
				const name = row.querySelector(".truncate")?.getBoundingClientRect();
				return {
					fontSize,
					fontWeight,
					color,
					backgroundColor,
					textTransform,
					left,
					width,
					height,
					nameLeft: name?.left,
				};
			});
			await expect(mine).toEqual(its);
		}
		await userEvent.click(priority);
		await waitFor(() => expect(scroller.scrollTop).toBe(0), { timeout: 3000 });
	},
};

export const RecentAndQueueStayInView: Story = {
	args: { projects: MARKED, sessions: SESSIONS, hasRecentAndQueue: true },
	beforeEach: () => {
		const recent = useRecentSessionsStore.getState();
		const tiers = useTierCollapseStore.getState();
		useRecentSessionsStore.setState({
			times: Object.fromEntries(
				SESSIONS.map(({ id }, index) => [id, DATE.getTime() - index]),
			),
		});
		return () => {
			useRecentSessionsStore.setState(recent);
			useTierCollapseStore.setState(tiers);
		};
	},
	play: async ({ canvasElement }) => {
		const scroller = scrollerOf(canvasElement);
		const labels = () =>
			pinnedSections(canvasElement).map((pin) => pin.textContent);
		await waitFor(() => expect(labels()).toEqual(["Sessions✋1🏃2"]));
		const end = scroller.scrollHeight - scroller.clientHeight;
		for (let top = 0; top <= end; top += 9) {
			await scrollTo(canvasElement, top);
			expectNoRowTwice(canvasElement);
		}
		await scrollTo(canvasElement, 900);
		await expect(labels()).toEqual([
			"Priority✋2",
			"Recent",
			"Queue",
			"Sessions✋1🏃2",
		]);
		for (const id of ["recent", "queue"] as const) {
			const pin = pinnedSections(canvasElement).find(
				(row) => row.dataset.fleetPinnedSection === id,
			);
			if (!pin) throw new Error(`${id} is not pinned.`);
			await expect(pin.offsetHeight).toBe(
				sectionInList(canvasElement, id).offsetHeight,
			);
			useTierCollapseStore.getState().toggle(id);
			await waitFor(() => expect(pin.textContent).toMatch(/\d$/));
			await expect(pin.textContent).toBe(
				sectionInList(canvasElement, id).textContent,
			);
			useTierCollapseStore.getState().toggle(id);
		}
		await waitFor(() => expect(labels()).toContain("Queue"));
		await scrollTo(canvasElement, 900);
		const queue = pinnedSections(canvasElement).find(
			(row) => row.dataset.fleetPinnedSection === "queue",
		);
		if (!queue) throw new Error("Queue is not pinned.");
		await userEvent.click(queue);
		await waitFor(
			() => {
				const pins = pinnedSections(canvasElement).slice(0, 2);
				expect(labels()).not.toContain("Queue");
				expect(topOf(sectionInList(canvasElement, "queue"))).toBeCloseTo(
					pins.at(-1)?.getBoundingClientRect().bottom ?? 0,
					0,
				);
			},
			{ timeout: 3000 },
		);
	},
};

export const AClickLandsTheProjectUnderThePinnedHeaders: Story = {
	args: { projects: MANY },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(pinnedRows(canvasElement)).not.toHaveLength(0));
		const target = pinnedRows(canvasElement).at(-1);
		if (!target) throw new Error("Nothing is pinned.");
		const id = target.dataset.fleetPinnedProject ?? "";
		await userEvent.click(target);
		await waitFor(
			() => {
				const pins = pinnedRows(canvasElement);
				expect(pins.map((row) => row.dataset.fleetPinnedProject)).not.toContain(
					id,
				);
				const view = scrollerOf(canvasElement).getBoundingClientRect();
				const topPins = pins.filter(
					(row) => topOf(row) < view.top + view.height / 2,
				);
				const under = view.top + topPins.length * FLEET_PROJECT_ROW_HEIGHT;
				const gap = topOf(rowInList(canvasElement, id)) - under;
				expect(gap).toBeGreaterThanOrEqual(-1);
				expect(gap).toBeLessThanOrEqual(FLEET_PROJECT_ROW_HEIGHT);
			},
			{ timeout: 3000 },
		);
	},
};

export const FocusStopsClearOfThePinnedHeaders: Story = {
	play: async ({ canvasElement }) => {
		await scrollTo(canvasElement, 600);
		const row = rowInList(
			canvasElement,
			"project-1",
		).querySelector<HTMLElement>('[role="button"].w-full');
		if (!row) throw new Error("The project has no rows.");
		row.focus();
		await scrollTo(canvasElement, scrollerOf(canvasElement).scrollTop);
		const covered = pinnedRows(canvasElement).some((pin) => {
			const box = pin.getBoundingClientRect();
			const rowBox = row.getBoundingClientRect();
			return box.top < rowBox.bottom - 1 && box.bottom > rowBox.top + 1;
		});
		await expect(covered).toBe(false);
	},
};

export const NumbersWhileCommandIsHeld: Story = {
	args: { projects: MANY },
	beforeEach: [
		showHeaderCounts,
		() => {
			useProjectNumbersStore
				.getState()
				.setIds(["priority", ...MANY.slice(0, 8).map(({ id }) => id)]);
			useCommandHeldStore.setState({ isHeld: true });
			return () => {
				useCommandHeldStore.setState({ isHeld: false });
				useProjectNumbersStore.getState().setIds([]);
			};
		},
	],
	play: async ({ canvasElement }) => {
		const numberOn = (row: HTMLElement) =>
			row.querySelector<HTMLElement>("[data-fleet-number]");
		await waitFor(() => expect(pinnedRows(canvasElement)).not.toHaveLength(0));
		await expect(
			numberOn(rowInList(canvasElement, "project-0")),
		).toHaveTextContent("⌘2");
		await expect(numberOn(rowInList(canvasElement, "project-9"))).toBeNull();
		const nameLeft = (row: HTMLElement) =>
			row.querySelector(".truncate")?.getBoundingClientRect().left ?? 0;
		const iconOn = (row: HTMLElement) =>
			row.querySelector<HTMLElement>(".relative > .rounded-sm");
		const still = nameLeft(rowInList(canvasElement, "project-9"));
		await expect(nameLeft(rowInList(canvasElement, "project-0"))).toBe(still);
		await expect(
			iconOn(rowInList(canvasElement, "project-0")),
		).not.toBeVisible();
		await expect(iconOn(rowInList(canvasElement, "project-9"))).toBeVisible();
		const countsLeft = () =>
			pinnedRows(canvasElement).map((row) =>
				Math.round(
					row.querySelector('[title*="workspace"]')?.getBoundingClientRect()
						.left ?? 0,
				),
			);
		const countsWhileHeld = countsLeft();
		for (const row of pinnedRows(canvasElement)) {
			const at = Number(row.dataset.fleetPinnedProject?.split("-")[1]);
			const pinned = numberOn(row);
			await expect(pinned?.textContent).toBe(at < 8 ? `⌘${at + 2}` : undefined);
			if (!pinned) continue;
			await expect(iconOn(row)).not.toBeVisible();
			await expect(nameLeft(row)).toBeCloseTo(still, 0);
			const number = pinned.getBoundingClientRect();
			await expect(number.right).toBeLessThan(nameLeft(row));
		}
		useCommandHeldStore.setState({ isHeld: false });
		await waitFor(() =>
			expect(canvasElement.querySelector("[data-fleet-number]")).toBeNull(),
		);
		await expect(iconOn(rowInList(canvasElement, "project-0"))).toBeVisible();
		await expect(nameLeft(rowInList(canvasElement, "project-0"))).toBe(still);
		await waitFor(() => expect(countsLeft()).toEqual(countsWhileHeld));
	},
};

const projectOrder = (canvasElement: HTMLElement) =>
	[...canvasElement.querySelectorAll<HTMLElement>("[data-fleet-project]")].map(
		(row) => Number(row.dataset.fleetProject?.split("-")[1]),
	);

const MANY_ORDER = MANY.map(({ id }) => Number(id.split("-")[1]));

/** Drags by `travel` px in all and gives where the dragged header was let go. */
async function dragBy(handle: HTMLElement, name: string, travel: number) {
	const start = topOf(handle);
	await dragWithMouse(handle, {
		ghostText: name,
		travel: (ghostTop) => start + travel - ghostTop,
	});
	await new Promise((resolve) => setTimeout(resolve, 500));
	return start + travel;
}

/** Every project folds at pickup, which used to slide the list under a still pointer. */
export const PuttingAProjectBackChangesNothing: Story = {
	args: { projects: MANY, sessions: SESSIONS },
	play: async ({ canvasElement }) => {
		await scrollTo(canvasElement, 1100);
		const row = rowInList(canvasElement, "project-6");
		const droppedAt = await dragBy(
			within(row).getByText("Status page"),
			"Status page",
			8,
		);
		await expect(projectOrder(canvasElement)).toEqual(MANY_ORDER);
		await expect(
			Math.abs(topOf(within(row).getByText("Status page")) - droppedAt),
		).toBeLessThan(3);
	},
};

export const ADroppedProjectStaysUnderThePointer: Story = {
	args: { projects: MANY, sessions: SESSIONS },
	play: async ({ canvasElement }) => {
		const name = within(rowInList(canvasElement, "project-0")).getByText(
			"Billing service",
		);
		const droppedAt = await dragBy(name, "Billing service", 60);
		await expect(projectOrder(canvasElement).slice(0, 4)).toEqual([1, 2, 0, 3]);
		const dropped = within(rowInList(canvasElement, "project-0")).getByText(
			"Billing service",
		);
		await expect(Math.abs(topOf(dropped) - droppedAt)).toBeLessThan(3);
	},
};

export const DraggingAPinnedHeaderMovesItsProject: Story = {
	args: { projects: MANY, sessions: SESSIONS },
	play: async ({ canvasElement }) => {
		const pin = await waitFor(() => {
			const found = pinnedRows(canvasElement).find(
				(row) => row.dataset.fleetPinnedProject === "project-5",
			);
			if (!found) throw new Error("project-5 is not pinned.");
			return found;
		});
		await dragBy(pin, "Email templates", -68);
		await expect(projectOrder(canvasElement).slice(0, 7)).toEqual([
			0, 1, 2, 5, 3, 4, 6,
		]);
	},
};

/** A filtered list can't be reordered, so the press must not scroll it either. */
export const APinnedHeaderStaysPutWhileDraggingIsOff: Story = {
	args: { projects: MANY, sessions: SESSIONS, isDragDisabled: true },
	play: async ({ canvasElement }) => {
		await scrollTo(canvasElement, 1100);
		const [pin] = pinnedRows(canvasElement);
		if (!pin) throw new Error("Nothing is pinned.");
		const { left, top } = pin.getBoundingClientRect();
		const at = { clientX: left + 40, clientY: top + 10, buttons: 1 };
		fireEvent.mouseDown(pin, at);
		fireEvent.mouseMove(document, { ...at, clientY: at.clientY + 40 });
		await scrollTo(canvasElement, scrollerOf(canvasElement).scrollTop);
		await expect(scrollerOf(canvasElement).scrollTop).toBe(1100);
		await expect(scrollerOf(canvasElement).style.paddingBottom).toBe("");
		fireEvent.mouseUp(document, at);
	},
};

/** Its row in the list takes the pinned copy's place, wherever the row's header sits in it. */
export const AGrabbedPinnedHeaderDoesNotJump: Story = {
	args: { projects: MANY, sessions: SESSIONS },
	play: async ({ canvasElement }) => {
		const pin = await waitFor(() => {
			const found = pinnedRows(canvasElement).at(-1);
			if (!found) throw new Error("Nothing is pinned.");
			return found;
		});
		const id = pin.dataset.fleetPinnedProject ?? "";
		const name = pin.querySelector(".truncate")?.textContent ?? "";
		const pinnedAt = topOf(within(pin).getByText(name));
		const { left, top } = pin.getBoundingClientRect();
		const at = { clientX: left + 40, clientY: top + 10, buttons: 1 };
		fireEvent.mouseDown(pin, at);
		fireEvent.mouseMove(document, { ...at, clientY: at.clientY - 8 });
		await new Promise((resolve) => setTimeout(resolve, 100));
		const row = within(rowInList(canvasElement, id)).getByText(name);
		await expect(Math.abs(topOf(row) - pinnedAt)).toBeLessThan(1);
		fireEvent.mouseUp(document, at);
	},
};

/** Pinned headers step aside for a drag, and used to pop back in 300ms after its drop. */
export const PinnedHeadersReturnWithTheDrop: Story = {
	args: { projects: MANY, sessions: SESSIONS },
	play: async ({ canvasElement }) => {
		await scrollTo(canvasElement, 1100);
		const pinsPerFrame: number[] = [];
		let isDragging = false;
		let frame = requestAnimationFrame(function watch() {
			const pins = pinnedRows(canvasElement).length;
			if (pins === 0) isDragging = true;
			const isUnfolded =
				rowInList(canvasElement, "project-6").offsetHeight > 60;
			if (isDragging && isUnfolded) pinsPerFrame.push(pins);
			frame = requestAnimationFrame(watch);
		});
		const row = rowInList(canvasElement, "project-6");
		await dragBy(within(row).getByText("Status page"), "Status page", 8);
		cancelAnimationFrame(frame);
		await expect(pinsPerFrame.length).toBeGreaterThan(5);
		await expect(Math.min(...pinsPerFrame.slice(1))).toBeGreaterThan(0);
	},
};
