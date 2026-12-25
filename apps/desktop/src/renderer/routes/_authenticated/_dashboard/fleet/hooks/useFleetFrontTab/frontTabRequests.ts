const listeners = new Set<(workspaceId: string) => void>();

/** The fork closed this workspace's front pane: decide its front tab again. */
export function requestFrontTab(workspaceId: string): void {
	for (const listener of listeners) listener(workspaceId);
}

export function onFrontTabRequest(
	listener: (workspaceId: string) => void,
): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}
