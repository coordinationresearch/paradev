import { useMemo } from "react";
import { resolveProjectIconUrl } from "renderer/hooks/host-projects/resolveProjectIconUrl";
import { useHostProjects } from "renderer/hooks/host-projects/useHostProjects";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider";
import { useHostWorkspacesReader } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { CLAUDE_MODELS, CODEX_MODELS } from "../../utils/modelCommands";
import type { FleetName } from "../../utils/names";
import { useRecentSessionsStore } from "../../utils/recentSessions";

const PEOPLE_STALE_MS = 10 * 60_000;

const model = (image: string, hint: string) => (name: string) =>
	({ kind: "model", id: name, name, hint, image }) satisfies FleetName;
const MODELS: readonly FleetName[] = [
	...CLAUDE_MODELS.map(model("claude", "Claude")),
	...CODEX_MODELS.map(model("codex", "Codex")),
];

/** What "@" can name: projects, the one the user wrote in last first, then Macs, models and the app's people. */
export function useFleetNames(): readonly FleetName[] {
	const { projects } = useHostProjects();
	const { sidebarProjects } = useCollections();
	const read = useHostWorkspacesReader();
	const { data: hosts } = electronTrpc.window.getFleetHosts.useQuery(
		undefined,
		{ staleTime: 60_000 },
	);
	const { data: people } = electronTrpc.window.getFleetPeople.useQuery(
		undefined,
		{ staleTime: PEOPLE_STALE_MS, retry: false },
	);

	return useMemo(() => {
		const { times } = useRecentSessionsStore.getState();
		const wrote = new Map<string, number>();
		for (const { id, projectId } of read().workspaces) {
			if (!projectId) continue;
			wrote.set(projectId, Math.max(wrote.get(projectId) ?? 0, times[id] ?? 0));
		}
		const isHidden = (id: string) =>
			sidebarProjects.get(id)?.isHidden === true ? 1 : 0;
		return [
			...projects
				.toSorted(
					(a, b) =>
						isHidden(a.id) - isHidden(b.id) ||
						(wrote.get(b.id) ?? 0) - (wrote.get(a.id) ?? 0) ||
						a.name.localeCompare(b.name),
				)
				.map(
					(project): FleetName => ({
						kind: "project",
						id: project.id,
						name: project.name,
						image: resolveProjectIconUrl(project),
						color: project.color,
					}),
				),
			...Object.entries(hosts ?? {}).map(
				([id, { name, key, image }]): FleetName => ({
					kind: "mac",
					id,
					name,
					alias: key,
					image,
				}),
			),
			...MODELS,
			...(people ?? []).map(
				({ id, name }): FleetName => ({ kind: "person", id, name }),
			),
		];
	}, [projects, sidebarProjects, read, hosts, people]);
}
