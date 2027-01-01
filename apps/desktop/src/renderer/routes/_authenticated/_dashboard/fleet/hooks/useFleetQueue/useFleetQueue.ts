import { useEffect, useMemo, useState } from "react";
import type { HostWorkspaceItem } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { type QueueItem, rankWorkspaces } from "../../utils/queue";
import { useQueueRanks } from "../../utils/queueRows";

/** Holds end and waits grow with no event to announce them. */
const TICK_MS = 3_000;

export function useFleetQueue(): {
	/** Null until every Mac has answered, failed, or served its last list. */
	ranked: QueueItem[] | null;
	items: ReadonlyMap<string, QueueItem>;
	workspaces: ReadonlyMap<string, HostWorkspaceItem>;
	now: number;
} {
	const { workspaces, isReady } = useHostWorkspaces();
	const ranks = useQueueRanks((state) => state.ranks);
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), TICK_MS);
		return () => clearInterval(timer);
	}, []);

	const ranked = useMemo(
		() => (isReady ? rankWorkspaces(workspaces, now, ranks) : null),
		[isReady, workspaces, now, ranks],
	);
	const items = useMemo(
		() => new Map((ranked ?? []).map((item) => [item.id, item])),
		[ranked],
	);
	const byId = useMemo(
		() => new Map(workspaces.map((workspace) => [workspace.id, workspace])),
		[workspaces],
	);
	return { ranked, items, workspaces: byId, now };
}
