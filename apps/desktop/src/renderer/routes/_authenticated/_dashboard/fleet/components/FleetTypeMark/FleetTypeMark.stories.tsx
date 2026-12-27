import type { Meta, StoryObj } from "@storybook/react-vite";
import type { SessionType } from "main/lib/fleet-upkeep";
import { type ReactNode, useState } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { DashboardSidebarExpandedWorkspaceRow } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspaceItem/components/DashboardSidebarExpandedWorkspaceRow";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarLanesStoryContent } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarLanesStory/components/SidebarLanesStoryContent";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import type {
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { expect, userEvent, within } from "storybook/test";
import { FLEET_SIDEBAR_PANEL_CLASS } from "../../utils/flatShell";
import type { QueueItem } from "../../utils/queue";
import { TYPE_MARKS, useWorkspaceTypes } from "../../utils/typeMark";
import { FleetSessionNameField } from "../FleetSessionName/components/FleetSessionNameField";
import { FleetTileHeader } from "../FleetTile/components/FleetTileHeader";

const DATE = new Date("2026-12-01T09:00:00.000Z");
const PROJECT = "project-billing";

/** One row of each type, then one the sorter couldn't place. */
const NAMES = {
	bug: "🧮 Tax rounding on refunds ⏳ 3h",
	feature: "🔁 Webhook retries ⏳ 40m",
	plan: "🧭 Billing roadmap ⏳ 5h",
	upkeep: "📦 Upgrade the build image ⏳ 1h",
	task: "🧾 Send the October invoices ⏳ 2d",
	none: "🔎 Something about search ⏳ 6h",
};

function rows(
	place: string,
	stage: string,
	overrides: Partial<DashboardSidebarWorkspace> = {},
): DashboardSidebarWorkspace[] {
	return Object.entries(NAMES).map(([type, name]) =>
		storyWorkspace({
			id: `${place}-${type}`,
			projectId: PROJECT,
			name: stage ? `${stage} ${name}` : name,
			...overrides,
		}),
	);
}

const inFolder = rows("folder", "✋");
// A row with a stage has no mark, so only these two groups show one.
const underProject = rows("project", "");
const topLevel = rows("session", "", { projectId: null, type: "session" });
const pinned = rows("pinned", "✋", { isPinned: true })
	.slice(0, 2)
	.map((workspace) => ({
		...workspace,
		projectName: "Billing service",
		projectIconUrl: null,
	}));

const children = (
	workspaces: DashboardSidebarWorkspace[],
): DashboardSidebarProjectChild[] =>
	workspaces.map((workspace) => ({ type: "workspace", workspace }));

const project: DashboardSidebarProject = {
	id: PROJECT,
	name: "Billing service",
	githubOwner: "acme",
	githubRepoName: "billing-service",
	iconUrl: null,
	color: "#3b82f6",
	createdAt: DATE,
	updatedAt: DATE,
	isCollapsed: false,
	groupId: null,
	children: [
		{
			type: "section",
			section: {
				id: "quick",
				projectId: PROJECT,
				name: "✋ quick",
				createdAt: DATE,
				isCollapsed: false,
				tabOrder: 0,
				color: null,
				workspaces: inFolder,
			},
		},
		...children(underProject),
	],
};

const noop = () => {};

function SidebarRows() {
	const projects = [project];
	const sessionChildren = children(topLevel);
	return (
		<div
			className={`${FLEET_SIDEBAR_PANEL_CLASS} w-[280px] py-1`}
			data-shot="sidebar"
		>
			<SidebarStoryFrame
				projects={projects}
				pinnedWorkspaces={pinned}
				sessionChildren={sessionChildren}
				activeWorkspaceId="folder-feature"
				agentStatuses={{
					"folder-bug": "working",
					"folder-plan": "permission",
					"project-task": "review",
					"session-upkeep": "failed",
				}}
			>
				<SidebarLanesStoryContent
					isCollapsed={false}
					orderedGroups={projects}
					displayedGroups={projects}
					displayedHiddenProjects={[]}
					displayedPinnedWorkspaces={pinned}
					displayedSessionWorkspaces={topLevel}
					sessionChildren={sessionChildren}
					workspaceShortcutLabels={new Map()}
					sortMode="manual"
					hostFilter="all"
					projectFilterQuery=""
					isFilterActive={false}
					hasNoMatches={false}
					isProjectDragDisabled={false}
					onSortModeChange={noop}
					onHostFilterChange={noop}
					onProjectFilterQueryChange={noop}
					onShowHiddenProject={noop}
					onWorkspaceHover={noop}
					onToggleProjectCollapsed={noop}
					onDeleteSection={noop}
					onRenameSection={noop}
					onToggleSectionCollapsed={noop}
				/>
			</SidebarStoryFrame>
		</div>
	);
}

const TILES: QueueItem[] = inFolder.map((workspace, index) => ({
	id: workspace.id,
	hostId: workspace.hostId,
	reachable: true,
	stage: "quick",
	priority: index === 0 ? "urgent" : null,
	title: workspace.name.replace(/^✋ | ⏳.*$/gu, ""),
	tag: "⏳ 3h",
	level: 1,
	score: 3,
	since: null,
}));

function Tiles({ width }: { width: number }) {
	return (
		<div className="flex flex-col gap-1.5" style={{ width }} data-shot="tiles">
			{TILES.map((item, slot) => (
				<section
					key={item.id}
					className="group flex flex-col overflow-hidden rounded-md border border-border bg-background"
				>
					<FleetTileHeader
						slot={slot}
						item={item}
						projectName="Billing service"
						hostName="Studio"
						onOpen={noop}
					/>
				</section>
			))}
		</div>
	);
}

/** One session on tiles that get narrower. */
function NarrowingTiles() {
	return (
		<div className="flex w-[520px] flex-col gap-1.5" data-shot="narrowing">
			{[520, 460, 420, 400, 380, 340, 280].map((width) => (
				<section
					key={width}
					style={{ width }}
					className="group flex flex-col overflow-hidden rounded-md border border-border bg-background"
				>
					<FleetTileHeader
						slot={0}
						item={{ ...TILES[3], priority: null }}
						projectName="Billing service"
						hostName="Studio"
						onOpen={noop}
					/>
				</section>
			))}
		</div>
	);
}

function Bars({ width }: { width: number }) {
	return (
		<div className="flex flex-col" style={{ width }} data-shot="bars">
			{inFolder.map((workspace) => (
				<div
					key={workspace.id}
					className="flex h-10 min-w-0 items-center gap-1.5 overflow-hidden px-2"
				>
					<FleetSessionNameField
						workspace={workspace}
						projectName="Billing service"
						onRename={() => true}
					/>
					<span className="size-6 shrink-0 rounded border border-border" />
				</div>
			))}
		</div>
	);
}

type RowProps = Partial<
	Parameters<typeof DashboardSidebarExpandedWorkspaceRow>[0]
>;

/** A row's other states, each at both indents. */
const STATES: [string, RowProps][] = [
	["Open", { isActive: true }],
	["Picked", { isSelected: true, isBulkSelectable: true }],
	["Renaming", { isRenaming: true, renameValue: "Tax rounding" }],
	["Asking", { workspaceStatus: "permission" }],
	["Faded", { className: "opacity-50" }],
];

function RowStates() {
	return (
		<div
			className={`${FLEET_SIDEBAR_PANEL_CLASS} w-[280px] py-1`}
			data-shot="states"
		>
			<SidebarStoryFrame projects={[]}>
				{(["grouped", "workspace", "top-level"] as const).flatMap(
					(indentation) =>
						STATES.map(([state, props], index) => (
							<DashboardSidebarExpandedWorkspaceRow
								key={`${indentation}-${state}`}
								workspace={{
									...inFolder[index],
									name: `🧮 ${state} ${indentation} ⏳ 3h`,
								}}
								indentation={indentation}
								isActive={false}
								isRenaming={false}
								renameValue=""
								onClick={noop}
								onCloseWorkspaceClick={noop}
								onRemoveFromSidebarClick={noop}
								onRenameValueChange={noop}
								onSubmitRename={noop}
								onCancelRename={noop}
								{...props}
							/>
						)),
				)}
			</SidebarStoryFrame>
		</div>
	);
}

const elsewhere = rows("elsewhere", "", {
	hostId: "another-mac",
	hostType: "remote-device",
});

function WithAnotherMac({ children }: { children: ReactNode }) {
	const utils = electronTrpc.useUtils();
	useState(() =>
		utils.window.getFleetHosts.setData(undefined, {
			"another-mac": { name: "Cloud", symbol: null, ssh: null, image: null },
		}),
	);
	return children;
}

function RowsOnAnotherMac() {
	return (
		<div
			className={`${FLEET_SIDEBAR_PANEL_CLASS} w-[280px] py-1`}
			data-shot="another-mac"
		>
			<SidebarStoryFrame projects={[]}>
				<WithAnotherMac>
					{elsewhere.map((workspace) => (
						<DashboardSidebarExpandedWorkspaceRow
							key={workspace.id}
							workspace={{
								...workspace,
								name: workspace.name.replace(/ ⏳.*$/u, ""),
							}}
							isActive={false}
							isRenaming={false}
							renameValue=""
							onClick={noop}
							onCloseWorkspaceClick={noop}
							onRemoveFromSidebarClick={noop}
							onRenameValueChange={noop}
							onSubmitRename={noop}
							onCancelRename={noop}
						/>
					))}
				</WithAnotherMac>
			</SidebarStoryFrame>
		</div>
	);
}

function sortTheRows(): void {
	const types = Object.keys(TYPE_MARKS) as SessionType[];
	useWorkspaceTypes.getState().setTypes(
		[inFolder, underProject, topLevel, pinned, elsewhere].flatMap((place) =>
			place.flatMap(({ id, hostId }) => {
				const type = types.find((word) => id.endsWith(`-${word}`));
				return type ? [{ id, hostId, type }] : [];
			}),
		),
	);
}

const marksIn = (canvas: HTMLElement) => [
	...canvas.querySelectorAll<HTMLElement>("[data-fleet-type]"),
];

/** Each mark is in its 22px row's right-edge column, clear of the name. */
async function expectMarksAtTheRight(canvas: HTMLElement): Promise<void> {
	for (const mark of marksIn(canvas)) {
		const row = mark.closest("[role=button]");
		const name = row?.querySelector("[data-fleet-row-name]");
		if (!row) throw new Error("A mark is outside a row.");
		const box = mark.getBoundingClientRect();
		const rowBox = row.getBoundingClientRect();
		await expect(rowBox.height).toBe(22);
		await expect(box.width).toBe(11);
		await expect(rowBox.right - box.right).toBe(8);
		if (name)
			await expect(name.getBoundingClientRect().right).toBeLessThanOrEqual(
				box.left,
			);
		const time = row.querySelector("[data-fleet-tag]");
		if (time)
			await expect(box.left - time.getBoundingClientRect().right).toBe(8);
	}
}

const meta = {
	component: SidebarRows,
	beforeEach: () => {
		const cleanUp = prepareSidebarStory();
		sortTheRows();
		return () => {
			useWorkspaceTypes.getState().setTypes([]);
			cleanUp();
		};
	},
} satisfies Meta<typeof SidebarRows>;

export default meta;
type Story = StoryObj<typeof meta>;

export const InTheSidebar: Story = {
	play: async ({ canvasElement }) => {
		await expect(marksIn(canvasElement)).toHaveLength(10);
		await expectMarksAtTheRight(canvasElement);
	},
};

export const RowsInEachState: Story = {
	render: () => <RowStates />,
	play: async ({ canvasElement }) => {
		await expect(marksIn(canvasElement)).toHaveLength(15);
		await expectMarksAtTheRight(canvasElement);
	},
};

/** The Mac ends its row, with the type mark before it or without one. */
export const AnotherMacAtTheRightEdge: Story = {
	render: () => <RowsOnAnotherMac />,
	play: async ({ canvasElement }) => {
		const macs = [
			...canvasElement.querySelectorAll<HTMLElement>("[data-fleet-mac]"),
		];
		await expect(macs).toHaveLength(6);
		await expect(marksIn(canvasElement)).toHaveLength(5);
		for (const mac of macs) {
			const row = mac.closest("[role=button]");
			if (!row) throw new Error("A Mac is outside a row.");
			const box = mac.getBoundingClientRect();
			await expect(row.getBoundingClientRect().right - box.right).toBe(8);
			const type = row.querySelector("[data-fleet-type]");
			if (type)
				await expect(type.getBoundingClientRect().right).toBeLessThan(box.left);
		}
	},
};

export const OnGridTiles: Story = { render: () => <Tiles width={640} /> };

export const OnNarrowGridTiles: Story = { render: () => <Tiles width={330} /> };

export const AsATileNarrows: Story = {
	render: () => <NarrowingTiles />,
	play: async ({ canvasElement }) => {
		const shown = [
			...canvasElement.querySelectorAll<HTMLElement>(
				"[data-fleet-project-name]",
			),
		].map((project) => {
			const box = project.parentElement;
			const title = project.previousElementSibling?.firstElementChild;
			if (!box || !title) throw new Error("A tile has no title.");
			const visible =
				project.getBoundingClientRect().top <
				box.getBoundingClientRect().bottom;
			if (visible) expect(title.scrollWidth).toBe(title.clientWidth);
			return visible;
		});
		await expect(shown[0]).toBe(true);
		await expect(shown.at(-1)).toBe(false);
	},
};

export const InTheSessionBar: Story = {
	render: () => <Bars width={1100} />,
	play: async ({ canvasElement }) => {
		const [mark] = marksIn(canvasElement);
		const left = mark.getBoundingClientRect().left;
		const [name] = within(canvasElement).getAllByRole("button", {
			name: "Rename session",
		});
		await userEvent.click(name);
		const box = within(canvasElement).getByRole("textbox");
		await expect(mark.getBoundingClientRect().left).toBe(left);
		await expect(mark.closest("[data-fleet-session-name]")).toHaveTextContent(
			"Billing service",
		);
		await expect(box.getBoundingClientRect().left).toBeGreaterThan(
			mark.getBoundingClientRect().right,
		);
	},
};

export const InANarrowSessionBar: Story = {
	render: () => <Bars width={560} />,
};
