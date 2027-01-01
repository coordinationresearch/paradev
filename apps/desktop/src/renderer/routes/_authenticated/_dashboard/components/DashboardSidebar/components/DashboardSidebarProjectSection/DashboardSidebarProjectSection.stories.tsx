import type { Meta, StoryObj } from "@storybook/react-vite";
import { useNewWorkspaceOverlayStore } from "renderer/routes/_authenticated/_dashboard/fleet/utils/newWorkspaceOverlay";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import {
	BILLING_PROJECT,
	BILLING_PROJECT_WITH_FOLDERS,
	EMPTY_PROJECT,
	WEBHOOK_RETRIES,
} from "../../fixtures";
import { prepareSidebarStory } from "../../storybook/prepareSidebarStory";
import { SidebarStoryFrame } from "../../storybook/SidebarStoryFrame";
import { DashboardSidebarProjectSection } from "./DashboardSidebarProjectSection";

const meta = {
	component: DashboardSidebarProjectSection,
	beforeEach: prepareSidebarStory,
	decorators: [
		(Story, { args, parameters }) => (
			<SidebarStoryFrame
				projects={[args.project]}
				activeWorkspaceId={parameters.activeWorkspaceId ?? null}
				isSidebarCollapsed={args.isSidebarCollapsed}
			>
				<div
					className={
						args.isSidebarCollapsed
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
		project: BILLING_PROJECT,
		workspaceShortcutLabels: new Map(),
		onWorkspaceHover: fn(),
		onToggleCollapse: fn(),
	},
} satisfies Meta<typeof DashboardSidebarProjectSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Expanded: Story = {};

export const Collapsed: Story = {
	args: { project: { ...BILLING_PROJECT, isCollapsed: true } },
};

export const CollapsedWithActiveWorkspace: Story = {
	args: { project: { ...BILLING_PROJECT, isCollapsed: true } },
	parameters: { activeWorkspaceId: WEBHOOK_RETRIES.id },
};

export const WithFolders: Story = {
	args: { project: BILLING_PROJECT_WITH_FOLDERS },
};

export const Empty: Story = {
	args: { project: EMPTY_PROJECT },
};

export const IconRail: Story = {
	args: { isSidebarCollapsed: true },
	parameters: { activeWorkspaceId: WEBHOOK_RETRIES.id },
};

export const ContextMenuOpen: Story = {
	play: async ({ canvasElement, args }) => {
		await userEvent.pointer({
			keys: "[MouseRight]",
			target: within(canvasElement).getByText("Billing service"),
		});
		await waitFor(() =>
			expect(within(document.body).getByRole("menu")).toBeVisible(),
		);
		await expect(args.onToggleCollapse).not.toHaveBeenCalled();
	},
};

export const ContextMenuStartsASession: Story = {
	beforeEach: () => {
		const { setAvailable, close } = useNewWorkspaceOverlayStore.getState();
		setAvailable(true);
		return () => {
			close();
			setAvailable(false);
			useNewWorkspaceDraftStore.getState().resetDraft();
		};
	},
	play: async ({ canvasElement, args }) => {
		const typing = document.createElement("input");
		canvasElement.append(typing);
		typing.focus();
		await userEvent.pointer({
			keys: "[MouseRight]",
			target: within(canvasElement).getByText("Billing service"),
		});
		await userEvent.click(
			await within(document.body).findByRole("menuitem", {
				name: "New workspace",
			}),
		);
		const overlay = () => useNewWorkspaceOverlayStore.getState();
		await waitFor(() =>
			expect(overlay().intent?.projectId).toBe(args.project.id),
		);
		await expect(overlay().returnFocus).toBe(typing);
		typing.remove();
	},
};
