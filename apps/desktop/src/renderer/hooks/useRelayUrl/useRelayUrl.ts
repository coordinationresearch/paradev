import { useQuery } from "@tanstack/react-query";
import { env } from "renderer/env.renderer";
import { apiTrpcClient } from "renderer/lib/api-trpc-client";
import { trustRelay } from "renderer/lib/direct-macs/routes";

/**
 * Relay base URL for client-side WS opens (terminal, eventBus).
 *
 * Comes from the API so this client and the host-service it talks to always
 * agree: resolving it separately on each side let them land on different
 * relays, which surfaces as a host that looks permanently offline.
 */
export function useRelayUrl(): string {
	const { data } = useQuery({
		queryKey: ["relay-endpoint"],
		queryFn: async () => {
			const endpoint = await apiTrpcClient.host.relayEndpoint.query();
			// Fleet: only the relay may say who can reach a Mac directly.
			if (endpoint?.url) trustRelay(endpoint.url);
			return endpoint;
		},
		staleTime: Number.POSITIVE_INFINITY,
		retry: 3,
	});
	return data?.url ?? env.RELAY_URL;
}
