import { useCallback } from "react";
import { env } from "renderer/env.renderer";
import { useHostWorkspacesReader } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import type { FleetName } from "../../utils/names";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { mentionNames } from "../../utils/sessionMention";

/** Reads the sessions "@" can name when its menu opens, since the list changes about once a second. */
export function useMentionSessions(
	workspaceId: string,
	names: readonly FleetName[],
): () => FleetName[] {
	const read = useHostWorkspacesReader();
	return useCallback(
		() =>
			mentionNames(
				read().workspaces,
				new Map(
					names
						.filter(({ kind }) => kind === "project")
						.map((project) => [project.id, project]),
				),
				useRecentSessionsStore.getState().times,
				workspaceId,
				env.NEXT_PUBLIC_WEB_URL,
			),
		[read, names, workspaceId],
	);
}
