import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { deriveHostWorkspacesQueryTargets } from "renderer/hooks/host-workspaces/useHostWorkspaces/useHostWorkspaces.utils";
import { useKnownHosts } from "renderer/hooks/known-hosts/useKnownHosts";
import { useNow } from "renderer/hooks/useNow";
import { useRelayUrl } from "renderer/hooks/useRelayUrl";
import { getHostEventBus } from "renderer/lib/host-event-bus";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { hostQueryFn } from "renderer/lib/hostQueryFn";
import {
	PICKED_QUERY_PROPS,
	pickQueryState,
} from "renderer/lib/pickQueryState";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { type AgentTree, buildAgentTree } from "../../utils/agentTree";
import { createPacedRefresh, readLineage } from "./lineageSource";

const MINUTE_MS = 60_000;
const REFRESH_REST_MS = 1_000;
const KEEP_ENDED_MS = 24 * 60 * MINUTE_MS;
const QUIET_MS = 30 * MINUTE_MS;
const MAX_ROWS = 200;

/**
 * Every agent in this workspace's family, on every Mac. It asks each Mac for
 * its agents while mounted, at most once per `restMs`, and again when that changes.
 */
export function useAgentTree(
	workspaceId: string,
	restMs = REFRESH_REST_MS,
): AgentTree {
	const queryClient = useQueryClient();
	const { activeHostUrl, machineId } = useLocalHostService();
	const relayUrl = useRelayUrl();
	const { hosts, organizationId } = useKnownHosts();
	const { workspaces, archivedWorkspaces } = useHostWorkspaces();
	const now = useNow(MINUTE_MS).getTime();

	const targets = useMemo(
		() =>
			deriveHostWorkspacesQueryTargets({
				activeHostUrl,
				hosts,
				machineId,
				relayUrl,
				fallbackOrganizationId: organizationId,
			}).map(({ organizationId, machineId, hostUrl }) => ({
				hostId: machineId,
				hostUrl,
				queryKey: [
					"host-service",
					"agent-lineage",
					organizationId,
					machineId,
				] as const,
			})),
		[activeHostUrl, hosts, machineId, organizationId, relayUrl],
	);

	const answers = useQueries({
		queries: targets.map(({ hostUrl, queryKey }) => ({
			queryKey,
			enabled: hostUrl !== null,
			networkMode: "always" as const,
			retry: 1,
			gcTime: Number.POSITIVE_INFINITY,
			refetchInterval: MINUTE_MS,
			queryFn: hostQueryFn(hostUrl, (url) =>
				readLineage(getHostServiceClientByUrl(url)),
			),
			notifyOnChangeProps: PICKED_QUERY_PROPS,
		})),
		combine: pickQueryState,
	});

	useEffect(() => {
		const stops = targets.flatMap(({ hostUrl, queryKey }) => {
			if (!hostUrl) return [];
			const bus = getHostEventBus(hostUrl);
			const paced = createPacedRefresh(
				() => queryClient.refetchQueries({ queryKey, exact: true }),
				() => new Promise((rested) => setTimeout(rested, restMs)),
			);
			const refresh = () => void paced.request();
			void queryClient.refetchQueries(
				{ queryKey, exact: true },
				{ cancelRefetch: false },
			);
			return [
				bus.on("agent:lifecycle", "*", refresh),
				bus.on("agent:bindings-changed", "*", refresh),
				bus.on("terminal:lifecycle", "*", refresh),
				bus.retain(),
				paced.dispose,
			];
		});
		return () => {
			for (const stop of stops) stop();
		};
	}, [targets, queryClient, restMs]);

	return useMemo(() => {
		const names = new Map(hosts.map((host) => [host.machineId, host.name]));
		return buildAgentTree({
			workspaceId,
			hosts: targets.map(({ hostId, hostUrl }, index) => ({
				hostId,
				name: names.get(hostId) ?? hostId,
				reachable: hostUrl !== null && !answers[index]?.isError,
				snapshot: answers[index]?.data,
			})),
			workspaces: new Map(
				[...workspaces, ...archivedWorkspaces].map(
					({ id, name, archivedAt }) => [
						id,
						{ name, archived: archivedAt !== null },
					],
				),
			),
			hideEndedBefore: now - KEEP_ENDED_MS,
			quietBefore: now - QUIET_MS,
			maxRows: MAX_ROWS,
		});
	}, [
		answers,
		archivedWorkspaces,
		hosts,
		now,
		targets,
		workspaceId,
		workspaces,
	]);
}
