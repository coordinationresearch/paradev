import { useLingui } from "@lingui/react/macro";
import type { AppRouter } from "@superset/host-service";
import { toast } from "@superset/ui/sonner";
import { workspaceTrpc } from "@superset/workspace-client";
import type { inferRouterOutputs } from "@trpc/server";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDelayElapsed } from "renderer/hooks/useDelayElapsed";
import { isTerminalClosing } from "../../../../utils/closingTerminals";

export type RestorableSession =
	inferRouterOutputs<AppRouter>["terminalAgents"]["restorable"][number];

/** The host marks a dead terminal's agent ended up to minutes after it died. */
const LOOK_AGAIN_MS = 15_000;
/** Past these, the page shows its actions whatever the host is doing. */
const LONGEST_LOOK_MS = 3_000;
const LONGEST_RESUME_MS = 45_000;

interface RestoreSessionsOptions {
	autoResume: boolean;
	longestLookMs?: number;
	longestResumeMs?: number;
}

/**
 * Fleet: brings back the agents that died under a workspace whose tabs are
 * gone. A tab resumes its own agent, so this runs only while there is none.
 */
export function useRestoreSessions(
	workspaceId: string,
	{
		autoResume,
		longestLookMs = LONGEST_LOOK_MS,
		longestResumeMs = LONGEST_RESUME_MS,
	}: RestoreSessionsOptions,
) {
	const { t } = useLingui();
	const { data, isLoading, failureCount, refetch } =
		workspaceTrpc.terminalAgents.restorable.useQuery(
			{ workspaceId },
			{ refetchInterval: LOOK_AGAIN_MS, gcTime: 0 },
		);
	const { mutateAsync: resume } =
		workspaceTrpc.terminalAgents.resume.useMutation();
	const [pending, setPending] = useState<RestorableSession[]>([]);
	const tried = useRef(new Set<string>());
	const isLookTooLong = useDelayElapsed(isLoading, longestLookMs);
	const isRestoring = pending.length > 0;

	useEffect(() => {
		if (!isRestoring) return;
		const timer = setTimeout(() => setPending([]), longestResumeMs);
		return () => clearTimeout(timer);
	}, [isRestoring, longestResumeMs]);

	const restore = useCallback(
		async (session: RestorableSession) => {
			const { agentSessionId, terminalId } = session;
			const settle = () =>
				setPending((all) =>
					all.filter((other) => other.agentSessionId !== agentSessionId),
				);
			tried.current.add(agentSessionId);
			setPending((all) => [...all, session]);
			try {
				// One that came back stays pending until its tab covers this page.
				if (!(await resume({ workspaceId, terminalId })).resumed) settle();
			} catch (error) {
				settle();
				console.error("[restore-session] failed", {
					workspaceId,
					terminalId,
					message: String(error),
				});
				// A toast, because the tab of another that came back covers this page.
				toast.error(t({ message: `Failed to resume ${session.agentLabel}` }), {
					action: {
						label: t({ message: "Retry" }),
						onClick: () => void restore(session),
					},
				});
			}
			void refetch();
		},
		[resume, refetch, t, workspaceId],
	);

	const sessions = (data ?? []).filter(
		({ terminalId }) => !isTerminalClosing(terminalId),
	);

	useEffect(() => {
		if (!autoResume) return;
		for (const session of data ?? []) {
			if (
				session.diedLast &&
				!tried.current.has(session.agentSessionId) &&
				!isTerminalClosing(session.terminalId)
			)
				void restore(session);
		}
	}, [autoResume, data, restore]);

	return {
		/** An older host has no such list, and its error must not hold the page. */
		isLooking: isLoading && failureCount === 0 && !isLookTooLong,
		restoring: pending[0] ?? null,
		sessions,
		restore,
	};
}
