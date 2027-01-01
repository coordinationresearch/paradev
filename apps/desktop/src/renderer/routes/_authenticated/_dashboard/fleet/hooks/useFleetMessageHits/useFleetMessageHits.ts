import { keepPreviousData } from "@tanstack/react-query";
import type { MessageHit, SearchedWorkspace } from "main/lib/fleet-messages";
import { useMemo } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";

export interface FleetMessageHits {
	byWorkspace: ReadonlyMap<string, MessageHit>;
	/** Macs whose messages couldn't be read, so only names were searched. */
	failed: string[];
	/** A Mac is being read for the first time, so more may come. */
	reading: boolean;
}

const NONE: FleetMessageHits = {
	byWorkspace: new Map(),
	failed: [],
	reading: false,
};

/** Fleet: what was said in each of these workspaces that has the typed words. */
export function useFleetMessageHits(
	query: string,
	workspaces: SearchedWorkspace[],
	enabled = true,
): FleetMessageHits {
	// Asked with no words too, so the Macs are read before the first letter.
	const { data } = electronTrpc.window.searchFleetMessages.useQuery(
		{ query, workspaces },
		{
			enabled,
			placeholderData: keepPreviousData,
			retry: false,
			staleTime: 0,
			gcTime: 0,
			refetchInterval: ({ state }) => (state.data?.reading ? 500 : false),
		},
	);
	return useMemo(() => {
		if (!enabled || !query || !data) return NONE;
		return {
			byWorkspace: new Map(data.hits.map((hit) => [hit.workspaceId, hit])),
			failed: data.failed,
			reading: data.reading,
		};
	}, [enabled, query, data]);
}
