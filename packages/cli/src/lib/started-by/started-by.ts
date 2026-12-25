import type { AppRouter as HostServiceRouter } from "@superset/host-service/trpc";
import {
	encodeStartedBy,
	FLEET_STARTED_BY_HEADER,
} from "@superset/shared/fleet-agent-lineage";
import { getHostId } from "@superset/shared/host-info";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import SuperJSON from "superjson";
import { readManifest } from "../host/manifest";

const LAUNCHES = new Set([
	"agents.run",
	"sessions.create",
	"workspaces.create",
	"workspaces.createLocal",
	"workspaces.createSession",
	"fleetLineage.registerRun",
]);

export interface LiveAgent {
	terminalId: string;
	launchId?: string;
	agentSessionId?: string;
	chatSessionId?: string;
}

export interface StartedByOptions {
	env?: Record<string, string | undefined>;
	hostId?: string;
	/** Asks the caller's own host which agents run in its workspace. */
	listAgents?: (
		workspaceId: string,
		signal: AbortSignal,
	) => Promise<LiveAgent[]>;
	timeoutMs?: number;
}

function localAgents(organizationId: string) {
	return (workspaceId: string, signal: AbortSignal): Promise<LiveAgent[]> => {
		const manifest = readManifest(organizationId);
		if (!manifest) throw new Error("The local host is not running");
		const client = createTRPCClient<HostServiceRouter>({
			links: [
				httpBatchLink({
					url: `${manifest.endpoint}/trpc`,
					transformer: SuperJSON,
					headers: { Authorization: `Bearer ${manifest.authToken}` },
				}),
			],
		});
		return client.terminalAgents.listByWorkspace.query(
			{ workspaceId },
			{ signal },
		);
	};
}

/**
 * The header that names the agent running this CLI, for a request that starts
 * work. Empty for a person: only an agent's wrapper exports a launch id.
 */
export async function startedByHeader(
	operations: readonly { path: string }[],
	organizationId: string,
	{
		env = process.env,
		hostId = getHostId(),
		listAgents = localAgents(organizationId),
		timeoutMs = 1_000,
	}: StartedByOptions = {},
): Promise<Record<string, string>> {
	if (!operations.some(({ path }) => LAUNCHES.has(path))) return {};
	const agentId = env.SUPERSET_AGENT_ID?.trim();
	const launchId = env.SUPERSET_AGENT_LAUNCH_ID?.trim();
	const terminalId = env.SUPERSET_TERMINAL_ID?.trim();
	const workspaceId = env.SUPERSET_WORKSPACE_ID?.trim();
	if (!agentId || !launchId || !terminalId || !workspaceId) return {};

	let own: LiveAgent | undefined;
	const signal = AbortSignal.timeout(timeoutMs);
	const agents = await Promise.race([
		Promise.resolve()
			.then(() => listAgents(workspaceId, signal))
			.catch(() => undefined),
		new Promise<undefined>((resolve) =>
			signal.addEventListener("abort", () => resolve(undefined)),
		),
	]);
	if (agents) {
		own = agents.find((agent) => agent.terminalId === terminalId);
		if (!own || (own.launchId && own.launchId !== launchId)) return {};
	}
	return {
		[FLEET_STARTED_BY_HEADER]: encodeStartedBy({
			hostId,
			workspaceId,
			terminalId,
			agentId,
			launchId,
			agentSessionId: own?.agentSessionId,
			chatSessionId: own?.chatSessionId,
		}),
	};
}
