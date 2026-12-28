import { useQueryClient } from "@tanstack/react-query";
import {
	getTerminalAgentBindingsQueryKey,
	type TerminalAgentBinding,
} from "renderer/hooks/host-service/useTerminalAgentBindings";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useHostWorkspacesReader } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { moveTargets } from "../../utils/moveTargets";
import { useFleetMove } from "../useFleetMove";

const AGENTS = [
	["claude", "Claude"],
	["codex", "Codex"],
] as const;

export interface MoveChoices {
	macs: { key: string; name: string; image: string | null }[];
	agents: { key: string; name: string }[];
	moveTo: (choice: { key: string; name: string }) => void;
}

/** The Macs a session can go to, and the agents that can take it over where it is. */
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
	const hostId = read().workspaces.find(({ id }) => id === workspaceId)?.hostId;
	if (!hostId) return null;
	const running = new Set(
		bindings
			?.filter(({ endedAt }) => endedAt === undefined)
			.map(({ agentId }) => agentId),
	);
	return {
		macs: moveTargets(hosts ?? {}, hostId),
		agents: AGENTS.filter(([key]) => !running.has(key)).map(([key, name]) => ({
			key,
			name,
		})),
		moveTo: ({ key, name }) => move({ workspaceId, hostId, to: key, name }),
	};
}
