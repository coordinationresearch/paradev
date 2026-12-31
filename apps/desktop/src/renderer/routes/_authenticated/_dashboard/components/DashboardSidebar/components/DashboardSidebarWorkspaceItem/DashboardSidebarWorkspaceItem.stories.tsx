import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ComponentProps, type ReactNode, useState } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { NEW_FOR_MS } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useIsNewSession";
import { ShownStageProvider } from "renderer/routes/_authenticated/_dashboard/fleet/utils/shownStageContext";
import { cloudRowDisplayState } from "renderer/routes/_authenticated/_dashboard/utils/cloudRowDisplayState";
import { expect, userEvent, waitFor, within } from "storybook/test";
import {
	CLOUD_MIGRATION,
	storyPullRequest,
	storyWorkspace,
	TAX_ROUNDING,
	WEBHOOK_RETRIES,
} from "../../fixtures";
import { prepareSidebarStory } from "../../storybook/prepareSidebarStory";
import { SidebarStoryFrame } from "../../storybook/SidebarStoryFrame";
import { DashboardSidebarWorkspaceItem } from "./DashboardSidebarWorkspaceItem";

const meta = {
	component: DashboardSidebarWorkspaceItem,
	beforeEach: prepareSidebarStory,
	decorators: [
		(Story, { args, parameters }) => (
			<SidebarStoryFrame
				activeWorkspaceId={parameters.isActive ? args.workspace.id : null}
				agentStatuses={{ [args.workspace.id]: parameters.agentStatus ?? null }}
				pinnedWorkspaces={[
					{ ...args.workspace, projectName: null, projectIconUrl: null },
				]}
			>
				<div className="w-64 bg-background py-2">
					<Story />
				</div>
			</SidebarStoryFrame>
		),
	],
	args: {
		workspace: TAX_ROUNDING,
	},
} satisfies Meta<typeof DashboardSidebarWorkspaceItem>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};

export const Active: Story = {
	parameters: { isActive: true },
};

export const AgentWorking: Story = {
	parameters: { agentStatus: "working" },
};

export const NeedsInput: Story = {
	parameters: { agentStatus: "permission" },
};

export const Unread: Story = {
	parameters: { agentStatus: "review" },
};

export const AgentFailed: Story = {
	parameters: { agentStatus: "failed" },
};

export const OpenPullRequest: Story = {
	args: { workspace: WEBHOOK_RETRIES },
};

export const DraftPullRequest: Story = {
	args: {
		workspace: {
			...WEBHOOK_RETRIES,
			pullRequest: storyPullRequest({ state: "draft" }),
		},
	},
};

export const MergedPullRequest: Story = {
	args: {
		workspace: {
			...WEBHOOK_RETRIES,
			pullRequest: storyPullRequest({ state: "merged" }),
		},
	},
};

export const Cloud: Story = {
	args: { workspace: { ...CLOUD_MIGRATION, pullRequest: null } },
};

export const CloudAsleep: Story = {
	args: {
		workspace: {
			...CLOUD_MIGRATION,
			pullRequest: null,
			sandbox: cloudRowDisplayState({
				status: "asleep",
				failureReason: null,
				agentStatus: null,
				agentStatusAt: null,
			}).sandbox,
		},
	},
};

export const RemoteHostOffline: Story = {
	args: {
		workspace: storyWorkspace({
			...TAX_ROUNDING,
			hostType: "remote-device",
			hostIsOnline: false,
		}),
	},
};

export const RemoteHostInitials: Story = {
	args: {
		workspace: storyWorkspace({
			...TAX_ROUNDING,
			hostType: "remote-device",
			hostIsOnline: false,
			hostAppearance: {
				hostName: "Studio Mac",
				icon: "prefix",
				color: "#22c55e",
			},
		}),
	},
	play: async ({ canvasElement }) => {
		await expect(within(canvasElement).getByText("SM")).toBeVisible();
	},
};

export const Selected: Story = {
	args: { isSelected: true, onSelectionClick: () => true },
};

export const InFolder: Story = {
	args: { isInSection: true },
};

export const LongName: Story = {
	args: {
		workspace: storyWorkspace({
			...TAX_ROUNDING,
			name: "Move the invoice PDF renderer to the shared document service",
		}),
	},
};

export const CreatedByATeammate: Story = {
	args: {
		workspace: storyWorkspace({
			...CLOUD_MIGRATION,
			pullRequest: null,
			isMine: false,
			creator: { userId: "user-priya", name: "Priya Raman", image: null },
		}),
	},
};

export const IconRail: Story = {
	args: { isCollapsed: true, workspace: WEBHOOK_RETRIES },
	parameters: { isActive: true },
};

export const DoubleClickStartsRename: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.dblClick(canvas.getByText("Fix tax rounding on refunds"));
		const input = await canvas.findByRole("textbox", {
			name: "Workspace name",
		});
		await userEvent.unhover(input);
		await expect(input).toHaveValue("Fix tax rounding on refunds");
		await waitFor(() => expect(input).toHaveFocus());
	},
};

const staged = (name: string) => ({
	workspace: storyWorkspace({ ...TAX_ROUNDING, name }),
});

/** Fleet: a blue dot until the user opens the session's last reply. */
export const UnreadReply: Story = {
	args: staged("✋ 🧾 Tax rounding ⏳ 5m"),
	parameters: { agentStatus: "review" },
	play: async ({ canvasElement }) => {
		await expect(within(canvasElement).getByLabelText("Unread")).toBeVisible();
	},
};

const DESKTOP = `data:image/svg+xml,${encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M1 3h14v8H1zM6 12h4v2H6z"/></svg>',
)}`;

const offline = (id: string, name: string) =>
	storyWorkspace({
		...TAX_ROUNDING,
		id,
		name,
		hostId: "offline-mac",
		hostType: "remote-device",
		hostIsOnline: false,
	});

function WithOfflineMac({ children }: { children: ReactNode }) {
	const utils = electronTrpc.useUtils();
	useState(() => {
		utils.window.getFleetHosts.setData(undefined, {
			"offline-mac": {
				name: "Studio32",
				symbol: null,
				ssh: null,
				key: "Studio32",
				takes: "worker",
				image: DESKTOP,
			},
		});
	});
	return children;
}

/** Fleet: the blue dot and a crossed-out Mac stand in one column, whatever their times' widths. */
export const MarksInOneColumn: Story = {
	args: staged("✋ 🧾 Tax rounding ⏳ 1.1h"),
	parameters: { agentStatus: "review" },
	render: (args) => (
		<WithOfflineMac>
			<DashboardSidebarWorkspaceItem {...args} />
			<DashboardSidebarWorkspaceItem
				workspace={offline("offline-short", "✋ 🚀 Launcher UI ⏳ 9h")}
			/>
			<DashboardSidebarWorkspaceItem
				workspace={offline("offline-long", "✋ ⚖️ Conflict review ⏳ 43h")}
			/>
		</WithOfflineMac>
	),
	play: async ({ canvasElement }) => {
		const centers = await waitFor(() => {
			const marks = [
				...canvasElement.querySelectorAll(
					'[data-fleet-dot="unread"] > *, [data-fleet-offline] > *',
				),
			].map((mark) => mark.getBoundingClientRect());
			expect(marks).toHaveLength(3);
			return marks.map(({ left, width }) => Math.round(left + width / 2));
		});
		await expect(new Set(centers).size).toBe(1);
	},
};

type ItemProps = ComponentProps<typeof DashboardSidebarWorkspaceItem>;

function MadeAgo({ ago, ...props }: ItemProps & { ago: number }) {
	const [createdAt] = useState(() => new Date(Date.now() - ago));
	return (
		<DashboardSidebarWorkspaceItem
			{...props}
			workspace={{ ...props.workspace, createdAt }}
		/>
	);
}

/** Fleet: a green dot in a session's first minute, with or without a stage, gone by itself after. */
export const NewSession: Story = {
	args: staged("🏃 🧾 Tax rounding 🟢 12m"),
	render: (args) => (
		<>
			<MadeAgo {...args} ago={0} />
			<MadeAgo
				workspace={storyWorkspace({ id: "no-stage", name: "Shipping labels" })}
				ago={0}
			/>
			<MadeAgo
				workspace={storyWorkspace({
					id: "nearly-old",
					name: "🏃 📦 Label printer 🟢 9m",
				})}
				ago={NEW_FOR_MS - 1500}
			/>
			<MadeAgo
				workspace={storyWorkspace({ id: "old", name: "🏃 🎨 Dark mode 🟢 1h" })}
				ago={NEW_FOR_MS + 1000}
			/>
		</>
	),
	play: async ({ canvasElement }) => {
		const isNew = (id: string) =>
			canvasElement.querySelector(
				`[data-fleet-row="${id}"] [data-fleet-dot="new"]`,
			) !== null;
		await expect(isNew("workspace-tax-rounding")).toBe(true);
		await expect(isNew("no-stage")).toBe(true);
		await expect(isNew("old")).toBe(false);
		await waitFor(() => expect(isNew("nearly-old")).toBe(false), {
			timeout: 3000,
		});
		await expect(isNew("workspace-tax-rounding")).toBe(true);
		const lefts = [
			...canvasElement.querySelectorAll('[data-fleet-dot="new"]'),
		].map((dot) => Math.round(dot.getBoundingClientRect().left));
		await expect(new Set(lefts).size).toBe(1);
	},
};

/** Fleet: a dot isn't in what a hovered row hides, and says what it means. */
export const DotOnHover: Story = {
	args: staged("✋ 🧾 Tax rounding ⏳ 5m"),
	parameters: { agentStatus: "review" },
	play: async ({ canvasElement }) => {
		const dot = await within(canvasElement).findByLabelText("Unread");
		await expect(dot.closest('[class*="group-hover:invisible"]')).toBeNull();
		await userEvent.hover(dot);
		const says = await within(document.body).findByRole("tooltip");
		await expect(says).toHaveTextContent("Unread");
	},
};

/** Fleet: an agent that stopped on an error keeps its red dot, and gets no second one. */
export const StoppedOnAnError: Story = {
	args: staged("✋ 🧾 Tax rounding ⏳ 4.1h"),
	parameters: { agentStatus: "failed" },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByLabelText("Agent failed")).toBeVisible();
		await expect(canvas.queryByLabelText("Unread")).toBeNull();
	},
};

/** Fleet: a check-in while it runs asks nothing of the user, so it has no dot. */
export const CheckInWhileRunning: Story = {
	args: staged("🏃 🧾 Tax rounding 🟢 12m"),
	parameters: { agentStatus: "review" },
	play: async ({ canvasElement }) => {
		await expect(within(canvasElement).queryByLabelText("Unread")).toBeNull();
	},
};

/** Fleet: the mark, stage icon and time stay out of the box, so typing over the name keeps them. */
export const RenamingAMarkedSession: Story = {
	args: {
		workspace: storyWorkspace({
			...WEBHOOK_RETRIES,
			name: "🚨 ✋ Fix tax rounding on refunds ⏳ 3h",
		}),
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.dblClick(canvas.getByText(/Fix tax rounding on refunds/));
		const input = await canvas.findByRole("textbox", {
			name: "Workspace name",
		});
		await expect(input).toHaveValue("Fix tax rounding on refunds");
		await expect(canvas.getByLabelText("Urgent")).toBeVisible();
		await expect(canvasElement).toHaveTextContent("✋");
	},
};

/** Fleet: a Priority row keeps its stage icon beside the box. */
export const RenamingInPriority: Story = {
	args: {
		workspace: storyWorkspace({
			...WEBHOOK_RETRIES,
			name: "🏃 Fix tax rounding on refunds 🟢 3h",
		}),
		indentation: "top-level",
		pinnedContext: { projectName: "Storefront", projectIconUrl: null },
	},
	decorators: [
		(Story) => (
			<ShownStageProvider value="running">
				<Story />
			</ShownStageProvider>
		),
	],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.dblClick(canvas.getByText(/Fix tax rounding on refunds/));
		const input = await canvas.findByRole("textbox", {
			name: "Workspace name",
		});
		await expect(input).toHaveValue("Fix tax rounding on refunds");
		await expect(canvasElement).toHaveTextContent("🏃");
	},
};
