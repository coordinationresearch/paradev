import type { Meta, StoryObj } from "@storybook/react-vite";
import { Command, CommandGroup, CommandList } from "@superset/ui/command";
import { cn } from "@superset/ui/utils";
import { type ContextType, type ReactNode, useState } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { freezeTime } from "renderer/lib/storybook/freezeTime";
import { offlineHost } from "renderer/lib/storybook/storyOfflineHost";
import { LAUNCHER_LIST_CLASS } from "renderer/routes/_authenticated/_dashboard/fleet/utils/launcherSheet";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { HostWorkspacesContext } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { expect, fn, within } from "storybook/test";
import { WorkspaceSwitcherRow } from "./WorkspaceSwitcherRow";

const NOW = new Date("2026-12-04T20:00:00Z").getTime();
const MINUTE = 60_000;

const base: AccessibleV2Workspace = {
	id: "base",
	name: "Search projects",
	branch: "search-projects",
	type: "worktree",
	createdAt: new Date(NOW - 6 * 60 * MINUTE),
	createdByUserId: "lee",
	createdByName: "Lee Kim",
	createdByImage: null,
	isCreatedByCurrentUser: true,
	projectId: "desktop",
	projectName: "Desktop",
	projectIconUrl: null,
	hostId: "mac",
	hostName: "Mac",
	hostType: "local-device",
	hostIsOnline: true,
	isInSidebar: true,
	agentStatus: "idle",
	lastAgentEventAt: null,
	pr: null,
	diffStats: null,
	sandbox: null,
	seenMarks: { terminals: [] },
	archivedAt: null,
	archiveReason: null,
};

type Session = Partial<AccessibleV2Workspace> & { id: string; tags?: string[] };

const SESSIONS: Session[] = [
	{
		id: "review",
		name: "🗂️ Session cards ⏳ 20m",
		tags: ["👀 review"],
		agentStatus: "review",
		lastAgentEventAt: NOW - 20 * MINUTE,
	},
	{
		id: "running",
		name: "🪄 One message box 🟢 40m · done ~7:15",
		tags: ["🏃 running"],
		agentStatus: "working",
		hostType: "remote-device",
		hostId: "studio",
		lastAgentEventAt: NOW - MINUTE,
	},
	{
		id: "late",
		name: "⭐ 🏃 📡 Send queue 🔴 8m late",
		agentStatus: "working",
		hostType: "remote-device",
		hostId: "studio",
		hostIsOnline: false,
		lastAgentEventAt: NOW - 2 * MINUTE,
	},
	{
		id: "failed",
		name: "📨 Chat send 🟠 4m",
		tags: ["🏃 running"],
		agentStatus: "failed",
		lastAgentEventAt: NOW - 3 * MINUTE,
	},
	{
		id: "again",
		name: "🔎 Search rows",
		tags: ["✅ done"],
		agentStatus: "working",
		lastAgentEventAt: NOW - MINUTE,
	},
	{
		id: "question",
		name: "🧭 Tab order ⏳ 2h",
		tags: ["✋ quick"],
		lastAgentEventAt: NOW - 120 * MINUTE,
	},
	{
		id: "done",
		name: "🎨 Bubble color ⏳ 3h",
		tags: ["✅ done"],
		lastAgentEventAt: NOW - 3 * 60 * MINUTE,
	},
	{
		id: "plain",
		name: "Notes on the release",
		lastAgentEventAt: NOW - 26 * 60 * MINUTE,
	},
];

const DESKTOP = `data:image/svg+xml,${encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M1 3h14v8H1zM6 12h4v2H6z"/></svg>',
)}`;

function WithStudio({ children }: { children: ReactNode }) {
	const utils = electronTrpc.useUtils();
	useState(() => {
		utils.window.getFleetHosts.setData(undefined, {
			studio: {
				name: "Studio",
				symbol: null,
				ssh: null,
				key: "Studio",
				takes: "worker",
				image: DESKTOP,
			},
		});
	});
	return children;
}

const hosts = {
	findWorkspace: (id: string) => SESSIONS.find((session) => session.id === id),
} as unknown as NonNullable<ContextType<typeof HostWorkspacesContext>>;

const row = (id: string): AccessibleV2Workspace => {
	const { tags: _, ...session } = SESSIONS.find((one) => one.id === id) ?? {
		id,
	};
	return { ...base, ...session };
};

const meta = {
	component: WorkspaceSwitcherRow,
	beforeEach: () => freezeTime(new Date(NOW)),
	args: { workspace: base, isCurrent: false, query: "", onSelect: fn() },
	decorators: [
		(Story) => (
			<HostWorkspacesContext.Provider value={hosts}>
				<Command
					shouldFilter={false}
					className={cn(
						LAUNCHER_LIST_CLASS,
						"h-auto w-[640px] rounded-[22px] bg-popover",
					)}
				>
					<CommandList className="max-h-none">
						<CommandGroup heading="Workspaces">
							<WithStudio>
								<Story />
							</WithStudio>
						</CommandGroup>
					</CommandList>
				</Command>
			</HostWorkspacesContext.Provider>
		),
		offlineHost,
	],
} satisfies Meta<typeof WorkspaceSwitcherRow>;

export default meta;
type Story = StoryObj<typeof meta>;

const option = (canvasElement: HTMLElement, name: RegExp) =>
	within(canvasElement).findByRole("option", { name });

/** Sessions in each stage, one with no stage, and the open one. */
export const Stages: Story = {
	render: (args) => (
		<>
			{SESSIONS.map(({ id }) => (
				<WorkspaceSwitcherRow
					{...args}
					key={id}
					workspace={row(id)}
					isCurrent={id === "done"}
				/>
			))}
		</>
	),
	play: async ({ canvasElement }) => {
		const review = await option(canvasElement, /Session cards/);
		await expect(within(review).getByText(/Session cards/)).toBeVisible();
		await expect(within(review).getAllByText(/20m/)).toHaveLength(1);
		await expect(
			review.querySelector('[data-fleet-stage="review"]'),
		).toBeVisible();
		const late = await option(canvasElement, /Send queue/);
		await expect(within(late).getByText("8m late")).toBeVisible();
		const current = await option(canvasElement, /Bubble color/);
		await expect(within(current).getByText("3h")).toBeVisible();
		await expect(within(current).getByText("Current")).toBeVisible();
		for (const live of [/Chat send/, /Search rows/]) {
			const row = await option(canvasElement, live);
			await expect(row.querySelector("[data-fleet-stage]")).toBeNull();
		}
	},
};

/** What a ⌘K search lists: the user's project's match, another project's, and one only in messages. */
export const Searched: Story = {
	args: { query: "session" },
	render: (args) => (
		<>
			<WorkspaceSwitcherRow
				{...args}
				workspace={row("review")}
				detail="none"
				number={1}
			/>
			<WorkspaceSwitcherRow
				{...args}
				workspace={row("running")}
				detail="project"
				number={2}
			/>
			<WorkspaceSwitcherRow
				{...args}
				workspace={row("plain")}
				detail="project"
				number={10}
				said={{
					fromUser: true,
					before: "Put the ",
					match: "session",
					after: " cards in the release notes",
				}}
			/>
		</>
	),
	play: async ({ canvasElement }) => {
		const here = await option(canvasElement, /Session cards/);
		await expect(within(here).queryByText("Desktop")).toBeNull();
		await expect(here).toHaveAttribute("data-fleet-number", "1");
		const elsewhere = await option(canvasElement, /One message box/);
		await expect(within(elsewhere).getByText("Desktop")).toBeVisible();
		const said = await option(canvasElement, /Notes on the release/);
		await expect(within(said).getByText(/in the release notes/)).toBeVisible();
		await expect(said).not.toHaveAttribute("data-fleet-number");
		const keysLeft = (one: HTMLElement) =>
			one.querySelector("[data-fleet-keys]")?.getBoundingClientRect().left;
		await expect(keysLeft(said)).toBe(keysLeft(here));
		await expect(said.querySelector("[data-fleet-keys]")).not.toBeVisible();
	},
};
