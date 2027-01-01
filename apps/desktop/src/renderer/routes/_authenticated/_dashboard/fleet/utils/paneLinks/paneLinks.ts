import type { SavedCopy } from "renderer/lib/terminal/terminal-runtime-registry";

/** A terminal on screen that doesn't show its live session. */
export interface PaneLink {
	workspaceId: string;
	phase: SavedCopy["phase"];
	/** When its session stopped answering, or was first asked. */
	since: number;
	/** The age of what it shows, or null when it shows nothing. */
	savedAt: number | null;
	/** It showed the live session before. */
	wasLive: boolean;
}

/** What one pill says for all the panes of a workspace. */
export interface WorkspaceLink {
	phase: SavedCopy["phase"];
	since: number;
	/** Null when several panes show copies, since each says its own age then. */
	savedAt: number | null;
	wasLive: boolean;
	copies: number;
}

function summarize(links: readonly PaneLink[]): WorkspaceLink | null {
	if (links.length === 0) return null;
	const ages = links.flatMap((link) => link.savedAt ?? []);
	return {
		phase: links.some((link) => link.phase === "waiting")
			? "waiting"
			: "catching-up",
		since: Math.min(...links.map((link) => link.since)),
		savedAt: ages.length === 1 ? (ages[0] ?? null) : null,
		wasLive: links.some((link) => link.wasLive),
		copies: ages.length,
	};
}

/** The panes that wait for their Mac, for the workspace's one connection pill. */
export function createPaneLinks() {
	const links = new Map<string, PaneLink>();
	const byWorkspace = new Map<string, WorkspaceLink | null>();
	const listeners = new Set<() => void>();

	const changed = (workspaceId: string) => {
		byWorkspace.set(
			workspaceId,
			summarize(
				[...links.values()].filter((link) => link.workspaceId === workspaceId),
			),
		);
		for (const listener of listeners) listener();
	};

	return {
		/** Returns how to take it back. */
		report(paneId: string, link: PaneLink): () => void {
			links.set(paneId, link);
			changed(link.workspaceId);
			return () => {
				if (links.get(paneId) !== link) return;
				links.delete(paneId);
				changed(link.workspaceId);
			};
		},

		/** This pane waits, so the pill speaks for it. */
		has(paneId: string): boolean {
			return links.has(paneId);
		},

		/** The same object until something changes, so it can be a React snapshot. */
		of(workspaceId: string): WorkspaceLink | null {
			return byWorkspace.get(workspaceId) ?? null;
		},

		subscribe(listener: () => void): () => void {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
	};
}

export const paneLinks = createPaneLinks();
