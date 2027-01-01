import { readName } from "../queue";

/** The sessions that share a name and a project with another one in the list, so only a branch tells them apart. */
export function repeatedNames(
	sessions: { id: string; name: string; projectId: string | null }[],
): Set<string> {
	const byName = Map.groupBy(
		sessions,
		({ name, projectId }) =>
			`${projectId}\n${readName(name).title.toLowerCase()}`,
	);
	return new Set(
		[...byName.values()]
			.filter((same) => same.length > 1)
			.flatMap((same) => same.map(({ id }) => id)),
	);
}
