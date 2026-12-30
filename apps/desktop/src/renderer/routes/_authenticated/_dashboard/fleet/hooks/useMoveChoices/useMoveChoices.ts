import { useQueryClient } from "@tanstack/react-query";
import { resolveProjectIconUrl } from "renderer/hooks/host-projects/resolveProjectIconUrl";
import {
	type HostProjectRow,
	useHostProjects,
} from "renderer/hooks/host-projects/useHostProjects";
import {
	getTerminalAgentBindingsQueryKey,
	type TerminalAgentBinding,
} from "renderer/hooks/host-service/useTerminalAgentBindings";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider";
import { useHostWorkspacesReader } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { moveTargets } from "../../utils/moveTargets";
import { projectTargets } from "../../utils/projectTargets";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { useFleetMove } from "../useFleetMove";

const AGENTS = [
	["claude", "Claude"],
	["codex", "Codex"],
] as const;

export interface MoveProject {
	key: string;
	name: string;
	iconUrl: string | null;
	color: string | null;
	isProject: true;
}

export interface MoveChoices {
	macs: { key: string; name: string; image: string | null }[];
	agents: { key: string; name: string }[];
	/** The projects on its Mac, the one the user wrote in last first. */
	projects: MoveProject[];
	/** Those the user hid from the sidebar. */
	hiddenProjects: MoveProject[];
	moveTo: (choice: { key: string; name: string; isProject?: boolean }) => void;
}

/** The Macs and projects a session can go to, and the agents that can take it over where it is. */
export function useMoveChoices(workspaceId: string): MoveChoices | null {
	const move = useFleetMove();
	const read = useHostWorkspacesReader();
	const { data: hosts } = electronTrpc.window.getFleetHosts.useQuery(
		undefined,
		{ staleTime: 60_000 },
	);
	// What the sidebar last read, so opening the menu asks the Mac nothing.
	const bindings = useQueryClient().getQueryData<TerminalAgentBinding[]>(
		getTerminalAgentBindingsQueryKey(workspaceId),
	);
	const { hostResults } = useHostProjects();
	const { sidebarProjects } = useCollections();
	const { workspaces } = read();
	const hostId = workspaces.find(({ id }) => id === workspaceId)?.hostId;
	if (!hostId) return null;
	const running = new Set(
		bindings
			?.filter(({ endedAt }) => endedAt === undefined)
			.map(({ agentId }) => agentId),
	);
	// Fleet moves only Claude's conversations between projects, and none on a rented Mac.
	const canChangeProject =
		hosts?.[hostId]?.takes !== "rented" &&
		[...running].every((agentId) => agentId === "claude");
	const targets = projectTargets(
		canChangeProject
			? (hostResults.find(({ target }) => target.machineId === hostId)?.rows ??
					[])
			: [],
		workspaces,
		workspaceId,
		useRecentSessionsStore.getState().times,
		(id) => sidebarProjects.get(id)?.isHidden === true,
	);
	const asChoice = (project: HostProjectRow): MoveProject => ({
		key: project.id,
		name: project.name,
		iconUrl: resolveProjectIconUrl(project),
		color: project.color,
		isProject: true,
	});
	return {
		projects: targets.shown.map(asChoice),
		hiddenProjects: targets.hidden.map(asChoice),
		macs: moveTargets(hosts ?? {}, hostId),
		agents: AGENTS.filter(([key]) => !running.has(key)).map(([key, name]) => ({
			key,
			name,
		})),
		moveTo: ({ key, name, isProject }) =>
			move({ workspaceId, hostId, to: key, name, isProject }),
	};
}
