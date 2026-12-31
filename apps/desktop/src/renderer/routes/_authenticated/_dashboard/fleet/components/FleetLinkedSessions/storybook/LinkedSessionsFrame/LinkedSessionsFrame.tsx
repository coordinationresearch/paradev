import { type ReactNode, useState } from "react";
import type { UseHostWorkspacesResult } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { SidebarStoryFrame } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/SidebarStoryFrame";
import { HostWorkspacesContext } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import type { FleetLink } from "shared/types/fleet-links";

const HOST = "studio";
const ARCHIVED_AT = new Date("2026-12-24T09:00:00Z").getTime();

const session = (id: string, name: string, tag?: string) => ({
	id,
	name,
	hostId: HOST,
	projectId: "shop",
	branch: id,
	type: "worktree",
	hostReachable: true,
	archivedAt: null,
	tags: tag ? [tag] : [],
});
const LIVE = [
	session("icons", "🏔️ App icons 🟢 30m", "🏃 running"),
	session("refunds", "🚨 🧮 Refund rounding ⏳ 40m", "✋ quick"),
	session("webhooks", "🔁 Webhook retries ⏳ 3h", "👀 review"),
	session(
		"long",
		"🗺️ A session whose name goes on for much longer than a pill has room for 🔴 12m",
		"🏃 running",
	),
];
const ARCHIVED = [
	{ ...session("exports", "🗃️ Exports"), archivedAt: ARCHIVED_AT },
	{
		...session("icons-before-its-move", "🏔️ App icons"),
		branch: "icons",
		archivedAt: ARCHIVED_AT,
	},
];
const HOST_WORKSPACES = {
	workspaces: LIVE,
	archivedWorkspaces: ARCHIVED,
	findWorkspace: (id: string) =>
		[...LIVE, ...ARCHIVED].find((row) => row.id === id),
	isReady: true,
	hostsSettled: true,
	cache: { resolveHostUrl: () => null, isSandboxHost: () => false },
} as unknown as UseHostWorkspacesResult;

function WithLinks({
	links,
	children,
}: {
	links: FleetLink[];
	children: ReactNode;
}) {
	const utils = electronTrpc.useUtils();
	useState(() => {
		utils.window.getFleetHosts.setData(undefined, {
			[HOST]: {
				name: "Studio",
				symbol: null,
				ssh: null,
				key: "Studio",
				takes: "worker",
				image: null,
			},
		});
		utils.window.getFleetLinks.setData({ hostId: HOST }, links);
	});
	return children;
}

/** Four open sessions and two archived ones, and what they said to each other. */
export function LinkedSessionsFrame({
	links,
	children,
}: {
	links: FleetLink[];
	children: ReactNode;
}) {
	return (
		<SidebarStoryFrame>
			<HostWorkspacesContext.Provider value={HOST_WORKSPACES}>
				<WithLinks links={links}>{children}</WithLinks>
			</HostWorkspacesContext.Provider>
		</SidebarStoryFrame>
	);
}
