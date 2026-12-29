import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { useNavigate } from "@tanstack/react-router";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useCleanView } from "../../hooks/useCleanView";
import { FLEET_SIDEBAR_PANEL_CLASS } from "../../utils/flatShell";
import { useFleetSettings } from "../../utils/fleetSettings";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { useQueueRanks } from "../../utils/queueRows";
import { FleetCleanButton } from "../FleetCleanButton";
import { FleetCleanProjectStrip } from "../FleetCleanProjectStrip";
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
const PROJECTS = [
	project("Billing", "#3b82f6", {
		"✋ quick": [CARDS, "✋ 🧾 Invoice totals ⏳ 3h"],
		"👀 review": ["👀 📦 Shipping labels ⏳ 5h"],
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
	project("Website", "#a855f7", { "🏃 running": ["🏃 🔎 Search 🟢 40m"] }),
];

function CleanSidebar({ projects }: { projects: DashboardSidebarProject[] }) {
	const navigate = useNavigate();
	const match = useMatchRoute()({ to: "/workspace/$workspaceId" });
	const openId = match === false ? null : match.workspaceId;
	const view = useCleanView({
		isEnabled: true,
		projects,
		pinnedWorkspaces: [],
		sessionChildren: [],
		openId,
		openProjectId: null,
	});
	return (
		<>
			<div className="flex justify-end px-2 pb-1">
				<FleetCleanButton />
			</div>
			<div className="flex-1 overflow-y-auto">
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
			</div>
			{view && (
				<FleetCleanProjectStrip
					projects={view.others}
					onPick={view.pickProject}
				/>
			)}
			<button
				type="button"
				className="sr-only"
				onClick={() =>
					navigate({
						to: "/workspace/$workspaceId",
						params: { workspaceId: INVITES },
					})
				}
			>
				Open Invites
			</button>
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

const prepare = (cleanLayout: "one" | "projects" | "list") => () => {
	useFleetSettings.setState({
		showsMacs: false,
		isClean: true,
		cleanLayout,
		cleanFolded: [],
	});
	useOpenedFoldersStore.setState({ ids: [] });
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

/** The open session's project, and the others a press away. */
export const OneProject: Story = {
	beforeEach: prepare("one"),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => expect(listed(canvasElement)).toEqual(["Billing"]));
		await expect(rows(canvasElement)).toEqual([
			INVITES,
			CARDS,
			"✋ 🧾 Invoice totals ⏳ 3h",
			"👀 📦 Shipping labels ⏳ 5h",
		]);
		await userEvent.click(
			canvas.getByRole("button", { name: "Docs, 12 waiting on you" }),
		);
		await waitFor(() => expect(listed(canvasElement)).toEqual(["Docs"]));
		await canvas.findByRole("button", { name: "Show 1 more" });
		await canvas.findByRole("button", { name: "Billing, 3 waiting on you" });
		await userEvent.click(canvas.getByRole("button", { name: "Open Invites" }));
		await waitFor(() =>
			expect(
				canvasElement
					.querySelector("[data-fleet-row][data-fleet-open]")
					?.getAttribute("data-fleet-row"),
			).toBe(INVITES),
		);
		await expect(listed(canvasElement)).toEqual(["Docs"]);
	},
};

export const EveryProject: Story = {
	beforeEach: prepare("projects"),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() =>
			expect(listed(canvasElement)).toEqual(["Billing", "Docs", "Mobile"]),
		);
		await expect(
			canvasElement.querySelector("[data-fleet-clean-folder]"),
		).toBeNull();
		await userEvent.click(
			await canvas.findByRole("button", { name: "Show 2 more" }),
		);
		await waitFor(() => expect(rows(canvasElement)).toContain(UPLOADS));
	},
};

export const OneList: Story = {
	beforeEach: prepare("list"),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByText("Next");
		await expect(listed(canvasElement)).toEqual([]);
		await waitFor(() => expect(rows(canvasElement)).toHaveLength(13));
		await userEvent.click(
			await canvas.findByRole("button", { name: "Show 4 more" }),
		);
		await waitFor(() => expect(rows(canvasElement)).toHaveLength(17));
	},
};

/** The user is watching it run, so its row stays. */
export const TheOpenSessionRuns: Story = {
	args: { activeWorkspaceId: TAXES },
	beforeEach: prepare("one"),
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(rows(canvasElement)).toContain(TAXES));
		await expect(rows(canvasElement)).toHaveLength(5);
	},
};

export const TheButtonBringsEverythingBack: Story = {
	beforeEach: prepare("one"),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const button = await canvas.findByRole("button", { name: "Clean mode" });
		await userEvent.click(
			canvas.getByRole("button", { name: "Clean mode layout" }),
		);
		const page = within(canvasElement.ownerDocument.body);
		await userEvent.click(
			await page.findByRole("menuitemradio", { name: "Every project" }),
		);
		await waitFor(() => expect(listed(canvasElement)).toHaveLength(3));
		await waitFor(() => expect(page.queryByRole("menu")).toBeNull());
		await expect(
			canvas.getByRole("button", { name: "Clean mode layout" }),
		).not.toHaveFocus();
		await userEvent.click(button);
		await canvas.findByText("Everything");
	},
};

export const NothingWaits: Story = {
	args: {
		projects: [project("Website", "#a855f7", { "🏃 running": [TAXES] })],
		activeWorkspaceId: null,
	},
	beforeEach: prepare("one"),
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(
				within(canvasElement).getByText("Nothing is waiting on you."),
			).toBeVisible(),
		);
	},
};
