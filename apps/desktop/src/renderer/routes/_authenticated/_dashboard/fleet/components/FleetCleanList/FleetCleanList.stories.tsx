import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { useState } from "react";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useCleanView } from "../../hooks/useCleanView";
import { FLEET_SIDEBAR_PANEL_CLASS } from "../../utils/flatShell";
import {
	type CleanLayout,
	DEFAULT_FLEET_SETTINGS,
	useFleetSettings,
} from "../../utils/fleetSettings";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { FLEET_INACTIVE } from "../../utils/projectTiers";
import { useQueueRanks } from "../../utils/queueRows";
import { useTierCollapseStore } from "../../utils/tierCollapse";
import { FleetGlideList } from "../FleetGlideList";
import { FleetPinnedHeaders } from "../FleetPinnedHeaders";
import { FleetViewButton } from "../FleetViewButton";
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
	const view = useCleanView({
		isEnabled: true,
		projects,
		pinnedWorkspaces: [],
		sessionChildren: [],
		openId,
	});
	return (
		<>
			<div className="flex justify-end px-2 pb-1">
				<FleetViewButton />
			</div>
			<div className="flex-1 overflow-y-auto" data-testid="scroller">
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

const prepare = (cleanLayout: CleanLayout) => () => {
	useFleetSettings.setState({ ...DEFAULT_FLEET_SETTINGS, cleanLayout });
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
	beforeEach: prepare("projects"),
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
		await expect(rows(canvasElement)).toContain(UPLOADS);
		await expect(rows(canvasElement)).not.toContain(TAXES);
		await userEvent.click(
			await canvas.findByRole("button", { name: "Show 1 more" }),
		);
		await canvas.findByRole("button", { name: "Show less" });
	},
};

/** The user's 2026-12-30 request: "I can't click to see running". */
export const ACountShowsItsStage: Story = {
	beforeEach: prepare("projects"),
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

export const TheNameShowsEverything: Story = {
	beforeEach: prepare("projects"),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const name = await canvas.findByRole("button", {
			name: "Website, show everything",
		});
		await userEvent.click(name);
		await waitFor(() => expect(rows(canvasElement)).toContain(PARKED));
		await expect(rows(canvasElement)).toContain(SEARCH);
		await expect(rows(canvasElement)).not.toContain(TAXES);
		await userEvent.click(name);
		await waitFor(() => expect(rows(canvasElement)).not.toContain(PARKED));
		await pressAll();
		await waitFor(() => expect(rows(canvasElement)).toContain(TAXES));
		await expect(rows(canvasElement)).toContain(PARKED);
		await pressAll();
		await waitFor(() => expect(rows(canvasElement)).not.toContain(TAXES));
	},
};

/** The user is watching it run, so its row stays. */
export const TheOpenSessionRuns: Story = {
	args: { activeWorkspaceId: TAXES },
	beforeEach: prepare("projects"),
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(rows(canvasElement)).toContain(TAXES));
		await expect(rows(canvasElement)).not.toContain(
			"🏃 🔁 Webhook retries 🟢 20m",
		);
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
			await canvas.findByRole("button", { name: "Show 5 more" }),
		);
		await waitFor(() => expect(rows(canvasElement)).toHaveLength(18));
		await expect(rows(canvasElement)).toContain(SHIPPED);
		await expect(rows(canvasElement)).not.toContain(TAXES);
		await pressAll();
		await waitFor(() => expect(rows(canvasElement)).toContain(TAXES));
		await expect(rows(canvasElement)).toContain(PARKED);
	},
};

export const TheViewPopoverPicksTheList: Story = {
	beforeEach: prepare("projects"),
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
		await canvas.findByText("Next");
		await userEvent.keyboard("{ArrowRight}");
		await canvas.findByText("Everything");
		await expect(page.getByRole("button", { name: "Running" })).toBeDisabled();
		const button = canvas.getByRole("button", { name: "View" });
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(page.queryByRole("radio")).toBeNull());
		await expect(button).toHaveFocus();
	},
};

export const NothingWaits: Story = {
	args: {
		projects: [project("Website", "#a855f7", { "🏃 running": [TAXES] })],
		activeWorkspaceId: null,
	},
	beforeEach: prepare("projects"),
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(listed(canvasElement)).toEqual(["Website"]));
		await expect(rows(canvasElement)).toEqual([]);
		await expect(count(canvasElement, "Website", "running")).toBeVisible();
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
	beforeEach: prepare("projects"),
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
	beforeEach: prepare("projects"),
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(listed(canvasElement)).toContain("Notes"));
		await scrollTo(canvasElement, 500);
		await expect(pins(canvasElement)).toEqual([]);

		const page = within(canvasElement.ownerDocument.body);
		await userEvent.click(within(canvasElement).getByLabelText("View"));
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
		await userEvent.click(within(canvasElement).getByLabelText("View"));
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
			within(canvasElement).getByLabelText("View, filtered"),
		);
		await userEvent.click(
			await page.findByRole("switch", { name: "Sticky headers" }),
		);
		await userEvent.click(
			await within(canvasElement).findByRole("button", {
				name: /^Show \d+ more$/,
			}),
		);
		await scrollTo(canvasElement, 400);
		await waitFor(() =>
			expect(pins(canvasElement)).toEqual(["priority", "queue"]),
		);
		await expect(
			canvasElement.querySelector('[data-fleet-pinned-section="queue"]'),
		).toHaveTextContent("Next");
	},
};
