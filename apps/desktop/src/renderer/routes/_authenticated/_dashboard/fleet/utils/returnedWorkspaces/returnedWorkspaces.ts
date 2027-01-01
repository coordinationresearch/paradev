/** Each workspace's Mac by URL, null while that Mac doesn't answer. */
export type HostUrls = ReadonlyMap<string, string | null>;

/** Workspaces whose Mac answers again, so what the app knows of them is old. */
export function returnedWorkspaces(before: HostUrls, now: HostUrls): string[] {
	return [...now]
		.filter(([id, hostUrl]) => hostUrl !== null && before.get(id) === null)
		.map(([id]) => id);
}
