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
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { FLEET_SIDEBAR_PANEL_CLASS } from "../../utils/flatShell";
import { type QueueItem, readName } from "../../utils/queue";
import { TYPE_MARKS, useWorkspaceTypes } from "../../utils/typeMark";
import { FleetSessionNameField } from "../FleetSessionName/components/FleetSessionNameField";
import { TileBar } from "../FleetTile/components/TileBar";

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
const onRename = fn(() => true);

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
			{TILES.map((item) => (
				<section key={item.id} className="flex h-[34px] bg-background">
					<TileBar
						item={item}
						name={item.title}
						projectName="Billing service"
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
			{[520, 420, 340, 280, 240, 200].map((width) => (
				<section
					key={width}
					style={{ width }}
					className="flex h-[34px] bg-background"
				>
					<TileBar
						item={{ ...TILES[3], priority: null }}
						name={TILES[3].title}
						projectName="Billing service"
						onOpen={noop}
					/>
				</section>
			))}
		</div>
	);
}

const billing = { name: "Billing service", iconUrl: null, color: null };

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
						project={billing}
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
			"another-mac": {
				name: "Cloud",
				symbol: null,
				ssh: null,
				key: "Studio",
				takes: "worker",
				image: null,
			},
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
		const mark = canvasElement.querySelector("[data-project-icon]");
		if (!mark) throw new Error("The bar has no project icon.");
		const left = mark.getBoundingClientRect().left;
		const [name] = within(canvasElement).getAllByRole("button", {
			name: "Rename session",
		});
		await userEvent.click(name);
		const box = within(canvasElement).getByRole("textbox");
		await expect(mark.getBoundingClientRect().left).toBe(left);
		await expect(mark.closest("[data-fleet-session-name]")).toHaveTextContent(
			"B",
		);
		await expect(box.getBoundingClientRect().left).toBeGreaterThan(
			mark.getBoundingClientRect().right,
		);
	},
};

/** ⌃⌥R opens the box with the keyboard already in it, and Escape gives the keyboard back. */
/** Where `text` starts on screen inside `element`. */
function lettersLeft(element: HTMLElement, text: string): number {
	const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
	while (walker.nextNode()) {
		const start = walker.currentNode.textContent?.indexOf(text) ?? -1;
		if (start < 0) continue;
		const range = document.createRange();
		range.setStart(walker.currentNode, start);
		range.setEnd(walker.currentNode, start + text.length);
		return range.getBoundingClientRect().left;
	}
	throw new Error(`"${text}" is not shown`);
}

export const RenamedFromTheKeyboard: Story = {
	render: () => (
		<div className="flex w-[900px] flex-col gap-2" data-shot="keyboard">
			<div className="flex h-10 min-w-0 items-center gap-1.5 px-2">
				<FleetSessionNameField
					workspace={{ ...inFolder[0], name: `🚨 ${inFolder[0].name}` }}
					project={billing}
					onRename={onRename}
				/>
				<span>Next in the bar</span>
			</div>
			<textarea aria-label="Terminal" className="border border-border" />
		</div>
	),
	play: async ({ canvasElement }) => {
		onRename.mockClear();
		const canvas = within(canvasElement);
		const terminal = canvas.getByRole("textbox", { name: "Terminal" });
		const press = "{Control>}{Alt>}[KeyR]{/Alt}{/Control}";
		const next = canvas.getByText("Next in the bar");
		const place = next.getBoundingClientRect().left;
		const letters = lettersLeft(
			canvas.getByRole("button", { name: "Rename session" }),
			readName(inFolder[0].name).title,
		);
		await userEvent.click(terminal);

		await userEvent.keyboard(press);
		const box = canvas.getByRole("textbox", { name: "Session name" });
		await expect(box).toHaveFocus();
		await expect(box.getBoundingClientRect().left + 4).toBeCloseTo(letters, 0);
		const { width } = box.getBoundingClientRect();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(terminal).toHaveFocus());
		await expect(onRename).not.toHaveBeenCalled();

		await userEvent.keyboard(`${press}Refund rounding`);
		await expect(
			canvas
				.getByRole("textbox", { name: "Session name" })
				.getBoundingClientRect().width,
		).toBe(width);
		await expect(next.getBoundingClientRect().left).toBe(place);
		await userEvent.keyboard("{Enter}");
		await expect(terminal).toHaveValue("");
		await expect(onRename).toHaveBeenCalledWith("🚨 ✋ Refund rounding ⏳ 3h");

		await userEvent.keyboard(`${press}A longer name than it had, typed`);
		const longer = canvas.getByRole("textbox", { name: "Session name" });
		await expect(longer.getBoundingClientRect().width).toBeGreaterThan(width);
		await expect(longer.scrollWidth).toBe(longer.clientWidth);
		await expect(longer.scrollLeft).toBe(0);
	},
};

export const ALongNameOpensAtItsStart: Story = {
	render: () => (
		<div className="flex h-10 w-[280px] items-center" data-shot="long-name">
			<FleetSessionNameField
				workspace={{
					...inFolder[0],
					name: "✋ Refund rounding for every invoice since March ⏳ 3h",
				}}
				project={billing}
				onRename={onRename}
			/>
		</div>
	),
	play: async ({ canvasElement }) => {
		await userEvent.keyboard("{Control>}{Alt>}[KeyR]{/Alt}{/Control}");
		const box = within(canvasElement).getByRole<HTMLInputElement>("textbox", {
			name: "Session name",
		});
		await expect(box.scrollWidth).toBeGreaterThan(box.clientWidth);
		await new Promise((done) => requestAnimationFrame(done));
		await expect(box.scrollLeft).toBe(0);
		await expect(box.selectionEnd).toBe(box.value.length);
		await expect(box.selectionStart).toBe(0);
	},
};

export const InANarrowSessionBar: Story = {
	render: () => <Bars width={560} />,
};
