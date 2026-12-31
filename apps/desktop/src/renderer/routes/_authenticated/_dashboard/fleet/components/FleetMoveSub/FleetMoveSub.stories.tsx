import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { useQueryClient } from "@tanstack/react-query";
import { type ComponentProps, type ContextType, useState } from "react";
import {
	type HostProjectRow,
	HostProjectsContext,
	type UseHostProjectsResult,
} from "renderer/hooks/host-projects/useHostProjects";
import { getTerminalAgentBindingsQueryKey } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { DROPDOWN_MENU_PARTS } from "renderer/lib/menuParts";
import { useCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider";
import { HostWorkspacesContext } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { expect, screen, userEvent } from "storybook/test";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { FleetMoveSub } from "./FleetMoveSub";

const drawn = { symbol: null, ssh: null, image: null };
const HOSTS = {
	laptop: { ...drawn, name: "Laptop", key: "Laptop", takes: "daily" as const },
	studio: {
		...drawn,
		image: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E",
		name: "Studio",
		key: "Studio",
		takes: "worker" as const,
	},
	rented: { ...drawn, name: "Rented", key: "Rented", takes: "rented" as const },
	spare: { ...drawn, name: "Spare", key: "Spare", takes: null },
};

const workspaces = {
	workspaces: [
		{ id: "on-laptop", hostId: "laptop" },
		{ id: "on-studio", hostId: "studio" },
		{ id: "on-rented", hostId: "rented" },
		{ id: "with-claude", hostId: "studio" },
		{ id: "notes", hostId: "laptop", projectId: "fleet", type: "worktree" },
		{ id: "deals", hostId: "laptop", projectId: "brain", type: "worktree" },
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
				"Website",
				"Paint",
				"Fleet",
				"Dance",
				"Chess",
				"Brain",
				"Notes",
				"Old app",
			].map((name) => project(name.toLowerCase(), name)),
		},
	],
} as unknown as UseHostProjectsResult;

function OpenMenu(props: ComponentProps<typeof FleetMoveSub>) {
	const utils = electronTrpc.useUtils();
	useState(() => utils.window.getFleetHosts.setData(undefined, HOSTS));
	const client = useQueryClient();
	useState(() =>
		client.setQueryData(getTerminalAgentBindingsQueryKey("with-claude"), [
			{ terminalId: "ended", agentId: "codex", endedAt: 1 },
			{ terminalId: "open", agentId: "claude" },
		]),
	);
	const { sidebarProjects } = useCollections();
	useState(() => {
		useRecentSessionsStore.setState({ times: { deals: 1 } });
		if (!sidebarProjects.has("old app"))
			sidebarProjects.insert({
				id: "old app",
				projectId: "old app",
				isHidden: true,
			} as never);
	});
	return (
		<HostProjectsContext.Provider value={projects}>
			<HostWorkspacesContext.Provider value={workspaces}>
				<DropdownMenu defaultOpen>
					<DropdownMenuTrigger>Session</DropdownMenuTrigger>
					<DropdownMenuContent className="w-52">
						<FleetMoveSub {...props} />
					</DropdownMenuContent>
				</DropdownMenu>
			</HostWorkspacesContext.Provider>
		</HostProjectsContext.Provider>
	);
}

const meta = {
	component: FleetMoveSub,
	args: { parts: DROPDOWN_MENU_PARTS, workspaceId: "on-laptop" },
	render: (args) => <OpenMenu {...args} />,
} satisfies Meta<typeof FleetMoveSub>;

export default meta;
type Story = StoryObj<typeof meta>;

async function offers(names: string[]) {
	const trigger = await screen.findByRole("menuitem", {
		name: "Move session to",
	});
	trigger.focus();
	await userEvent.keyboard("{ArrowRight}");
	await screen.findByRole("menuitem", { name: "Codex" });
	const items = screen.getAllByRole("menuitem").map((item) => item.textContent);
	await expect(items.slice(1)).toEqual(names);
}

/** The main Mac's session can go to any Mac that takes sessions. */
export const FromTheDailyMac: Story = {
	play: async () => {
		await offers(["Studio", "Rented", "Claude", "Codex"]);
		// The Mac's own icon, as its rows have; a plain one when it has none.
		const icon = (name: string) =>
			screen.getByRole("menuitem", { name }).querySelector('[style*="mask"]');
		await expect(icon("Studio")).not.toBeNull();
		await expect(icon("Rented")).toBeNull();
	},
};

/** A rented Mac takes sessions only from the daily one. */
export const FromAWorker: Story = {
	args: { workspaceId: "on-studio" },
	play: () => offers(["Laptop", "Claude", "Codex"]),
};

/** A rented Mac sends none, so only the agents are left. */
export const FromARentedMac: Story = {
	args: { workspaceId: "on-rented" },
	play: () => offers(["Claude", "Codex"]),
};

/** The agent already running it isn't offered; one that ended can take over again. */
export const RunningClaude: Story = {
	args: { workspaceId: "with-claude" },
	play: () => offers(["Laptop", "Codex"]),
};

/** The project the user wrote in last comes first; past five, the rest fold away with the hidden ones last. */
export const ToAnotherProject: Story = {
	args: { workspaceId: "notes" },
	play: async () => {
		await offers([
			"Studio",
			"Rented",
			"Claude",
			"Codex",
			"BBrain",
			"CChess",
			"DDance",
			"NNotes",
			"PPaint",
			"More projects",
		]);
		screen.getByRole("menuitem", { name: "More projects" }).focus();
		await userEvent.keyboard("{ArrowRight}");
		const website = await screen.findByRole("menuitem", { name: /Website/ });
		const items = [
			...(website
				.closest('[role="menu"]')
				?.querySelectorAll('[role="menuitem"]') ?? []),
		].map((item) => item.textContent);
		await expect(items).toEqual(["WWebsite", "OOld app"]);
	},
};
