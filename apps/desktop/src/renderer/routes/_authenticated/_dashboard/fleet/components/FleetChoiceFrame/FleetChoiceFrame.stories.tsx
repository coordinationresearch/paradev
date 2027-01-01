import type { Meta, StoryObj } from "@storybook/react-vite";
import { Command, CommandInput } from "@superset/ui/command";
import { useQueryClient } from "@tanstack/react-query";
import { type ContextType, type ReactNode, useState } from "react";
import { useFrameStackStore } from "renderer/commandPalette/core/frames";
import {
	type HostProjectRow,
	HostProjectsContext,
	type UseHostProjectsResult,
} from "renderer/hooks/host-projects/useHostProjects";
import { getTerminalAgentBindingsQueryKey } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { HostWorkspacesContext } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { expect, fn, screen, userEvent } from "storybook/test";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { FleetMergeFrame } from "../FleetMergeFrame";
import { FleetMoveFrame } from "../FleetMoveFrame";
import { FleetChoiceFrame } from "./FleetChoiceFrame";

const drawn = { symbol: null, ssh: null, image: null };
const HOSTS = {
	laptop: { ...drawn, name: "Laptop", key: "Laptop", takes: "daily" as const },
	studio: { ...drawn, name: "Studio", key: "Studio", takes: "worker" as const },
	rented: { ...drawn, name: "Rented", key: "Rented", takes: "rented" as const },
};

const session = (id: string, name: string, more = {}) => ({
	id,
	name,
	projectId: "fleet",
	hostId: "laptop",
	type: "worktree",
	archivedAt: null,
	...more,
});

const workspaces = {
	workspaces: [
		session("lag", "⌨️ Typing lag 🟢 1h30m"),
		session("cache", "⭐ ✋ 📦 Zoom & cache ⏳ 5m"),
		session("slide", "🎞️ Slide bug 🟢 2h"),
		session("alone", "📬 Inbox 🟢 3m", { projectId: "memo" }),
	],
	isReady: true,
} as unknown as NonNullable<ContextType<typeof HostWorkspacesContext>>;

const project = (id: string, name: string) =>
	({
		id,
		name,
		icon: "none",
		color: null,
		repoOwner: null,
	}) as unknown as HostProjectRow;

const projects = {
	projects: [],
	isReady: true,
	hostResults: [
		{
			target: { machineId: "laptop" },
			reachable: true,
			rows: [
				project("core", "Core"),
				project("fleet", "Fleet"),
				project("memo", "Memo"),
			],
		},
	],
} as unknown as UseHostProjectsResult;

function Palette({ children }: { children: ReactNode }) {
	const utils = electronTrpc.useUtils();
	const client = useQueryClient();
	useState(() => {
		utils.window.getFleetHosts.setData(undefined, HOSTS);
		client.setQueryData(getTerminalAgentBindingsQueryKey("lag"), [
			{ terminalId: "open", agentId: "claude" },
		]);
		useRecentSessionsStore.setState({
			times: { slide: 1, cache: 2, alone: 3 },
		});
		useFrameStackStore.setState({ open: true });
	});
	return (
		<HostProjectsContext.Provider value={projects}>
			<HostWorkspacesContext.Provider value={workspaces}>
				<Command
					shouldFilter={false}
					className="w-[640px] rounded-xl border [&_[cmdk-group]]:px-2"
				>
					<CommandInput aria-label="Search" />
					{children}
				</Command>
			</HostWorkspacesContext.Provider>
		</HostProjectsContext.Provider>
	);
}

const meta = {
	component: FleetChoiceFrame,
	args: { heading: "", empty: "", choices: [] },
	decorators: [
		(Story) => (
			<Palette>
				<Story />
			</Palette>
		),
	],
} satisfies Meta<typeof FleetChoiceFrame>;

export default meta;
type Story = StoryObj<typeof meta>;

const names = async () => {
	await screen.findAllByRole("option");
	return screen.getAllByRole("option").map((option) => option.textContent);
};

/** The other Macs, the agent that isn't running it, then the other projects, as in the row's menu. */
export const Move: Story = {
	render: () => <FleetMoveFrame workspaceId="lag" name="⌨️ Typing lag" />,
	play: async () => {
		await expect(await names()).toEqual([
			"Studio",
			"Rented",
			"Codex",
			"PPeer",
			"CCove",
		]);
		await expect(screen.getByText("Move ⌨️ Typing lag to")).toBeVisible();
	},
};

/** Its project's other sessions on its Mac, the one the user wrote to last first. */
export const Merge: Story = {
	render: () => <FleetMergeFrame workspaceId="lag" name="⌨️ Typing lag" />,
	play: async () => {
		await expect(await names()).toEqual(["📦 Zoom & cache", "🎞️ Slide bug"]);
	},
};

/** The only session of its project there: it says so. */
export const NothingToMergeInto: Story = {
	render: () => <FleetMergeFrame workspaceId="alone" name="📬 Inbox" />,
	play: async () => {
		await expect(
			await screen.findByText(
				"This project has no other session on this Mac to merge into.",
			),
		).toBeVisible();
	},
};

const pick = fn();

/** Return picks the highlighted one and closes ⌘K. */
export const Picks: Story = {
	args: {
		heading: "Move it to",
		choices: [
			{ key: "a", name: "Studio", onSelect: () => pick("a") },
			{ key: "b", name: "Rented", onSelect: () => pick("b") },
		],
	},
	play: async () => {
		pick.mockClear();
		await names();
		await userEvent.click(screen.getByRole("combobox"));
		await userEvent.keyboard("{ArrowDown}{Enter}");
		await expect(pick.mock.calls).toEqual([["b"]]);
		await expect(useFrameStackStore.getState().open).toBe(false);
	},
};
