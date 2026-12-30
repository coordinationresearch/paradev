import type { Meta, StoryObj } from "@storybook/react-vite";
import { useSidebarSectionsCollapseStore } from "renderer/stores/sidebar-sections-collapse";
import { expect, fn, userEvent, within } from "storybook/test";
import {
	SESSION_CHILDREN,
	SESSION_CHILDREN_WITH_FOLDER,
	SESSIONS,
} from "../../fixtures";
import { prepareSidebarStory } from "../../storybook/prepareSidebarStory";
import { SidebarStoryFrame } from "../../storybook/SidebarStoryFrame";
import { DashboardSidebarSessionsSection } from "./DashboardSidebarSessionsSection";

const meta = {
	component: DashboardSidebarSessionsSection,
	beforeEach: prepareSidebarStory,
	decorators: [
		(Story, { args, parameters }) => (
			<SidebarStoryFrame
				sessionChildren={parameters.sessionChildren ?? SESSION_CHILDREN}
				activeWorkspaceId={parameters.activeWorkspaceId ?? null}
				isSidebarCollapsed={args.isCollapsed}
			>
				<div
					className={
						args.isCollapsed
							? "w-13 bg-background py-2"
							: "w-64 bg-background py-2"
					}
				>
					<Story />
				</div>
			</SidebarStoryFrame>
		),
	],
	args: {
		sessionWorkspaces: SESSIONS,
		sessionChildren: SESSION_CHILDREN,
		onWorkspaceHover: fn(),
		onDeleteSection: fn(),
		onRenameSection: fn(),
		onToggleSectionCollapse: fn(),
	},
} satisfies Meta<typeof DashboardSidebarSessionsSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Sessions: Story = {};

export const ActiveSession: Story = {
	parameters: { activeWorkspaceId: SESSIONS[0].id },
};

export const WithFolder: Story = {
	args: { sessionChildren: SESSION_CHILDREN_WITH_FOLDER },
	parameters: { sessionChildren: SESSION_CHILDREN_WITH_FOLDER },
};

export const NoSessions: Story = {
	args: { sessionWorkspaces: [], sessionChildren: [] },
	parameters: { sessionChildren: [] },
};

const STAGED = SESSION_CHILDREN.map((child, index) =>
	child.type === "workspace"
		? {
				...child,
				workspace: {
					...child.workspace,
					name: `${index === 0 ? "✋" : "🏃"} 🧠 ${child.workspace.name}`,
				},
			}
		: child,
);

export const StageCountsShowOpenAndFolded: Story = {
	args: { sessionChildren: STAGED },
	parameters: { sessionChildren: STAGED },
	play: async ({ canvasElement }) => {
		const header = within(canvasElement).getByRole("button", {
			name: "Sessions",
		});
		const counts = `Sessions✋1🏃${STAGED.length - 1}`;
		await expect(header).toHaveAttribute("aria-expanded", "true");
		await expect(header).toHaveTextContent(counts);
		await userEvent.click(header);
		await expect(header).toHaveAttribute("aria-expanded", "false");
		await expect(header).toHaveTextContent(counts);
	},
};

export const Collapsed: Story = {
	beforeEach: () => {
		useSidebarSectionsCollapseStore.getState().toggle("sessions");
	},
};

export const IconRail: Story = {
	args: { isCollapsed: true },
};
