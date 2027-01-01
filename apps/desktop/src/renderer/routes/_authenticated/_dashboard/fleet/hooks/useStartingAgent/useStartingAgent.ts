import { workspaceTrpc } from "@superset/workspace-client";
import { useEffect, useMemo, useState } from "react";
import { LONGEST_START_MS, startingAgent } from "../../utils/startingAgent";

/**
 * The agent just started in this terminal, from its start until it reports or
 * takes too long. A Mac on an older ParaFleet can't say.
 */
export function useStartingAgent({
	workspaceId,
	terminalId,
	isUnreported,
	staysLate = false,
	longestMs = LONGEST_START_MS,
}: {
	workspaceId: string;
	/** Null when there is no terminal. */
	terminalId: string | null;
	/** Its Mac hasn't named an agent here. */
	isUnreported: boolean;
	/** Past the longest start too, for an agent that was here before it. */
	staysLate?: boolean;
	longestMs?: number;
}) {
	const [reportedIn, setReportedIn] = useState<string | null>(null);
	if (!isUnreported && terminalId !== reportedIn) setReportedIn(terminalId);
	// It starts once: an agent that left gives the pane back to the shell.
	const isAsked =
		isUnreported && terminalId !== null && terminalId !== reportedIn;
	const { data, dataUpdatedAt, isLoading } =
		workspaceTrpc.terminalAgents.starting.useQuery(
			{ workspaceId, terminalId: terminalId ?? "" },
			{
				enabled: isAsked,
				retry: false,
				staleTime: Number.POSITIVE_INFINITY,
				gcTime: 0,
			},
		);
	const startedAt = data ? dataUpdatedAt - data.ageMs : null;
	const [lateStart, setLateStart] = useState<number | null>(null);
	useEffect(() => {
		if (startedAt === null || !isAsked) return;
		const timer = setTimeout(
			() => setLateStart(startedAt),
			Math.max(0, startedAt + longestMs - Date.now()),
		);
		return () => clearTimeout(timer);
	}, [startedAt, isAsked, longestMs]);
	const isLate =
		startedAt !== null &&
		(lateStart === startedAt || Date.now() - startedAt >= longestMs);
	const [seenStart, setSeenStart] = useState<number | null>(null);
	if (isAsked && !isLate && startedAt !== seenStart) setSeenStart(startedAt);
	const isStarting =
		isAsked &&
		startedAt !== null &&
		(!isLate || (staysLate && seenStart === startedAt));
	const agentId = data?.agentId;
	const agent = useMemo(
		() =>
			isStarting && terminalId !== null && agentId
				? startingAgent({ workspaceId, terminalId, agentId, startedAt })
				: null,
		[isStarting, workspaceId, terminalId, agentId, startedAt],
	);
	return {
		agent,
		launchPrompt: agent ? (data?.prompt ?? null) : null,
		isAskingHost: isAsked && isLoading,
	};
}
