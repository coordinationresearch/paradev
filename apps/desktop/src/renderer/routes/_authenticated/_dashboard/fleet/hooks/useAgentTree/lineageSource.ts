import type { AppRouter } from "@superset/host-service";
import { isMissingProcedureError } from "@superset/shared/missing-procedure-error";
import type { inferRouterOutputs } from "@trpc/server";
import { createTrailingRefreshScheduler } from "renderer/hooks/host-service/useGitStatus/createTrailingRefreshScheduler";
import type { AgentTreeHost } from "../../utils/agentTree";

type Snapshot = NonNullable<AgentTreeHost["snapshot"]>;
type LiveAgents = inferRouterOutputs<AppRouter>["terminalAgents"]["list"];

interface LineageClient {
	fleetLineage: { snapshot: { query: () => Promise<Snapshot> } };
	terminalAgents: { list: { query: () => Promise<LiveAgents> } };
}

/** A host without lineage still names its live agents, which can be parents elsewhere. */
export async function readLineage(client: LineageClient): Promise<Snapshot> {
	try {
		return await client.fleetLineage.snapshot.query();
	} catch (error) {
		if (!isMissingProcedureError(error)) throw error;
		return {
			rows: [],
			agents: (await client.terminalAgents.list.query()).map((agent) => ({
				...agent,
				definitionId: agent.definitionId,
				title: undefined,
				launchId: agent.launchId,
				agentSessionId: agent.agentSessionId,
				chatSessionId: agent.chatSessionId,
				backgroundTasks: agent.backgroundTasks,
				subagents: agent.subagents,
			})),
			resumed: [],
		};
	}
}

/** Refreshes at once, then keeps a burst of requests to one refresh per `rest`. */
export function createPacedRefresh(
	refresh: () => Promise<unknown>,
	rest: () => Promise<unknown>,
) {
	return createTrailingRefreshScheduler(async () => {
		await refresh().catch(() => {});
		await rest();
	});
}
