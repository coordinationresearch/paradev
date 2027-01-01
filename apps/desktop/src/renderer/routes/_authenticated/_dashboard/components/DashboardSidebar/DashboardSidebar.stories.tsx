import type { Meta, StoryObj } from "@storybook/react-vite";
import { FLEET_INACTIVE } from "renderer/routes/_authenticated/_dashboard/fleet/utils/projectTiers";
import {
	expect,
	fireEvent,
	fn,
	userEvent,
	waitFor,
	within,
} from "storybook/test";
import {
	GROUPED_PROJECTS,
	HIDDEN_PROJECTS,
	PINNED_WORKSPACE,
	PROJECT_GROUPS,
	PROJECTS,
	SESSION_CHILDREN,
	WEBHOOK_RETRIES,
} from "./fixtures";
import {
	dragWithMouse,
	expectWithinFrames,
	laneOrder,
} from "./storybook/dragWithMouse";
import { prepareSidebarStory } from "./storybook/prepareSidebarStory";
import { SidebarLanesStory } from "./storybook/SidebarLanesStory";

const meta = {
	component: SidebarLanesStory,
	beforeEach: prepareSidebarStory,
	args: {
		projects: PROJECTS,
		pinnedWorkspaces: [PINNED_WORKSPACE],
		sessionChildren: SESSION_CHILDREN,
		activeWorkspaceId: WEBHOOK_RETRIES.id,
		onSortModeChange: fn(),
		onHostFilterChange: fn(),
		onShowHiddenProject: fn(),
	},
} satisfies Meta<typeof SidebarLanesStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithUserSections: Story = {
	args: { projects: GROUPED_PROJECTS, projectGroups: PROJECT_GROUPS },
};

export const NoProjects: Story = {
	args: {
		projects: [],
		pinnedWorkspaces: [],
		sessionChildren: [],
		activeWorkspaceId: null,
	},
};

export const FilterWithMatches: Story = {
	args: { initialFilterQuery: "ledger" },
};

export const FilterWithNoMatch: Story = {
	args: { initialFilterQuery: "kubernetes" },
};

export const IconRail: Story = {
	args: { isCollapsed: true },
};

export const CollapsingAProjectHidesItsWorkspaces: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(
			canvas.getByText("Redirect the old API reference"),
		).toBeVisible();
		await userEvent.click(canvas.getByText("Documentation site"));
		await waitFor(() =>
			expect(
				canvas.queryByText("Redirect the old API reference"),
			).not.toBeInTheDocument(),
		);
		await expect(canvas.getByText("Fix tax rounding on refunds")).toBeVisible();
	},
};

export const CollapsingTheSessionsLaneHidesItsRows: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByRole("button", { name: "Sessions" }));
		await waitFor(() =>
			expect(
				canvas.queryByText("Summarize the Tuesday incident"),
			).not.toBeInTheDocument(),
		);
		// Fleet: as on a project row, it shows under the pointer or with focus.
		const newSession = canvas.getByRole("button", { name: "New session" });
		newSession.focus();
		await waitFor(() => expect(newSession).toBeVisible());
	},
};

const LANES = ["Pinned", "Projects", "Sessions"];

function laneHeader(canvasElement: HTMLElement, label: string) {
	return within(canvasElement).getByRole("button", { name: label });
}

/** Projects has a heading only while a lane is dragged. Else its first project is its top. */
function projectsTop(canvasElement: HTMLElement) {
	const project = canvasElement.querySelector<HTMLElement>(
		'[aria-label="Projects"], [data-fleet-project]',
	);
	if (!project) throw new Error("No project is shown.");
	return top(project);
}

const top = (element: HTMLElement) => element.getBoundingClientRect().top;

export const DraggingSessionsAboveProjectsPutsItUnderPinned: Story = {
	play: async ({ canvasElement }) => {
		await dragWithMouse(laneHeader(canvasElement, "Sessions"), {
			ghostText: "Sessions",
			travel: (ghostTop) => projectsTop(canvasElement) - 4 - ghostTop,
		});
		await waitFor(() =>
			expect(laneOrder(canvasElement, LANES)).toEqual([
				"Pinned",
				"Sessions",
				"Projects",
			]),
		);
	},
};

export const DraggingSessionsAbovePinnedPutsItFirst: Story = {
	play: async ({ canvasElement }) => {
		await dragWithMouse(laneHeader(canvasElement, "Sessions"), {
			ghostText: "Sessions",
			travel: (ghostTop) =>
				top(laneHeader(canvasElement, "Pinned")) - 12 - ghostTop,
		});
		await waitFor(() =>
			expect(laneOrder(canvasElement, LANES)).toEqual([
				"Sessions",
				"Pinned",
				"Projects",
			]),
		);
	},
};

export const PickingUpALaneAndReleasingItChangesNothing: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await dragWithMouse(laneHeader(canvasElement, "Sessions"), {
			ghostText: "Sessions",
			travel: () => 0,
		});
		await expectWithinFrames(async () =>
			expect(canvas.getByText("Fix tax rounding on refunds")).toBeVisible(),
		);
		await waitFor(() => expect(laneOrder(canvasElement, LANES)).toEqual(LANES));
	},
};

export const DraggingAProjectOntoAnEmptySectionHeaderMovesItThere: Story = {
	args: { projects: GROUPED_PROJECTS, projectGroups: PROJECT_GROUPS },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const section = canvas.getByText("Archive");
		await dragWithMouse(canvas.getByText("Billing service"), {
			ghostText: "Billing service",
			travel: (ghostTop) => top(section) - ghostTop,
		});
		await waitFor(() => {
			const project = top(canvas.getByText("Billing service"));
			expect(project).toBeGreaterThan(top(canvas.getByText("Archive")));
			expect(project).toBeLessThan(top(canvas.getByText("Inactive")));
		});
	},
};

const TIERED = {
	projects: PROJECTS.map((project) =>
		project.name === "Mobile app"
			? { ...project, groupId: FLEET_INACTIVE }
			: project,
	),
	hiddenProjects: HIDDEN_PROJECTS,
};

function tier(canvasElement: HTMLElement, name: "inactive" | "hidden") {
	const element = canvasElement.querySelector<HTMLElement>(
		`[data-fleet-tier="${name}"]`,
	);
	if (!element) throw new Error(`The ${name} tier is not shown.`);
	return within(element);
}

export const FleetTiers: Story = { args: TIERED };

function projectOpacity(canvasElement: HTMLElement, name: string) {
	const box = within(canvasElement)
		.getByText(name)
		.closest("[data-fleet-project]")?.firstElementChild;
	if (!box) throw new Error(`${name} is not in the sidebar.`);
	return getComputedStyle(box).opacity;
}

export const FleetAProjectWithNothingOngoingIsFaded: Story = {
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(projectOpacity(canvasElement, "Documentation site")).toBe("0.5"),
		);
		await expect(projectOpacity(canvasElement, "Billing service")).toBe("1");
	},
};

export const FleetABusyAgentKeepsItsProjectBright: Story = {
	args: { agentStatuses: { "workspace-docs-main": "working" } },
	play: async ({ canvasElement }) => {
		await waitFor(() =>
			expect(projectOpacity(canvasElement, "Mobile app")).toBe("0.5"),
		);
		await expect(projectOpacity(canvasElement, "Documentation site")).toBe("1");
	},
};

export const FleetTiersWithHiddenOpen: Story = {
	args: TIERED,
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await expect(canvas.queryByText("Legacy API")).not.toBeInTheDocument();
		await userEvent.click(canvas.getByRole("button", { name: "Hidden 2" }));
		await userEvent.click(await canvas.findByText("Legacy API"));
		await expect(args.onShowHiddenProject).toHaveBeenCalledWith(
			"project-legacy-api",
		);
	},
};

export const FleetDraggingAProjectIntoInactive: Story = {
	args: { hiddenProjects: HIDDEN_PROJECTS },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await dragWithMouse(canvas.getByText("Documentation site"), {
			ghostText: "Documentation site",
			travel: (ghostTop) => top(canvas.getByText("Inactive")) - ghostTop,
		});
		await waitFor(() =>
			expect(
				tier(canvasElement, "inactive").getByText("Documentation site"),
			).toBeVisible(),
		);
	},
};

export const FleetDraggingAnInactiveProjectBackToProjects: Story = {
	args: TIERED,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await dragWithMouse(
			tier(canvasElement, "inactive").getByText("Mobile app"),
			{
				ghostText: "Mobile app",
				travel: (ghostTop) => projectsTop(canvasElement) - ghostTop,
			},
		);
		await waitFor(() =>
			expect(
				tier(canvasElement, "inactive").queryByText("Mobile app"),
			).not.toBeInTheDocument(),
		);
		await expect(canvas.getByText("Mobile app")).toBeVisible();
	},
};

export const FleetADroppedProjectStaysWhereItWasLetGo: Story = {
	args: {
		projects: [
			...["one", "two", "three", "four", "five"].map((name) => ({
				...PROJECTS[0],
				id: `project-long-${name}`,
				name: `Long ${name}`,
			})),
			{ ...PROJECTS[1], children: [] },
			...Array.from({ length: 16 }, (_, index) => ({
				...PROJECTS[2],
				id: `project-inactive-${index}`,
				name: `Inactive ${index}`,
				groupId: FLEET_INACTIVE,
			})),
		],
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const docs = () => canvas.getByText("Documentation site");
		docs().scrollIntoView({ block: "center" });
		let droppedAt = 0;
		await dragWithMouse(docs(), {
			ghostText: "Documentation site",
			travel: (ghostTop) => {
				droppedAt = top(canvas.getByText("Inactive"));
				return droppedAt - ghostTop;
			},
		});
		await waitFor(() => {
			expect(
				tier(canvasElement, "inactive").getByText("Documentation site"),
			).toBeVisible();
			expect(canvas.getAllByText("Long one")).toHaveLength(1);
		});
		await new Promise((resolve) => setTimeout(resolve, 400));
		const twoRows = 2 * 26;
		await expect(Math.abs(top(docs()) - droppedAt)).toBeLessThan(twoRows);
	},
};

export const FleetDraggingAProjectIntoFoldedHidden: Story = {
	args: TIERED,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await dragWithMouse(canvas.getByText("Mobile app"), {
			ghostText: "Mobile app",
			travel: (ghostTop) => top(canvas.getByText("Hidden 2")) - ghostTop,
		});
		await expect(await canvas.findByText("Hidden 3")).toBeVisible();
		await waitFor(() =>
			expect(canvas.queryByText("Mobile app")).not.toBeInTheDocument(),
		);
	},
};

export const FleetDraggingAHiddenProjectIntoInactive: Story = {
	args: TIERED,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByRole("button", { name: "Hidden 2" }));
		await waitFor(() => expect(canvas.getByText("Legacy API")).toBeVisible());
		await dragWithMouse(canvas.getByText("Legacy API"), {
			ghostText: "Legacy API",
			travel: (ghostTop) => top(canvas.getByText("Mobile app")) - ghostTop,
		});
		await waitFor(() =>
			expect(
				tier(canvasElement, "inactive").getByText("Legacy API"),
			).toBeVisible(),
		);
	},
};

export const DraggingTheFirstPinShowsTheTargetOnlyUnderThePointer: Story = {
	args: { pinnedWorkspaces: [] },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const row = "Fix tax rounding on refunds";
		const pinTarget = () =>
			canvasElement.querySelector<HTMLElement>("[data-pin-drop-target]");
		await dragWithMouse(canvas.getByText(row), {
			ghostText: row,
			travel: (ghostTop) => {
				const target = pinTarget();
				if (!target) return 0;
				expect(target).toHaveAttribute("data-pin-drop-target", "idle");
				const rect = target.getBoundingClientRect();
				return rect.top + rect.height / 2 - 14 - ghostTop;
			},
			beforeDrop: async () => {
				await expect(pinTarget()).toHaveAttribute(
					"data-pin-drop-target",
					"over",
				);
				await expect(canvas.queryByText("Drop to pin")).not.toBeInTheDocument();
				fireEvent.keyDown(document, { key: "Escape", code: "Escape" });
			},
		});
	},
};
