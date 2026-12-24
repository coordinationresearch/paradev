import type { WorkspaceState } from "@superset/panes";
import type { PageRequest } from "shared/types/fleet-pages";

const PAGE_KINDS = new Set(["page", "pages-list", "fleet-page"]);

/**
 * Tidy's `page_shown`: the sidebar is open and its active pane is a page or
 * the Pages list, which shows the page a request named.
 */
export function pageShowing({
	open,
	sidebar,
}: {
	open: boolean | undefined;
	sidebar: WorkspaceState<unknown> | undefined;
}): boolean {
	if (!open || !sidebar) return false;
	const tab = sidebar.tabs.find((t) => t.id === sidebar.activeTabId);
	const paneId = tab?.activePaneId;
	const pane = paneId ? tab?.panes[paneId] : undefined;
	return pane !== undefined && PAGE_KINDS.has(pane.kind);
}

/**
 * Splits the requests this window holds into the ones it can open now and
 * the ones that wait: a workspace this app has no layout for yet waits until
 * the sidebar creates one. A newer request for a workspace replaces an older
 * one.
 */
export function requestsToApply(
	held: Iterable<PageRequest>,
	hasLayout: (workspaceId: string) => boolean,
): { apply: PageRequest[]; wait: PageRequest[] } {
	const newest = new Map<string, PageRequest>();
	for (const request of held) {
		const seen = newest.get(request.workspaceId);
		if (!seen || request.at > seen.at) newest.set(request.workspaceId, request);
	}
	const apply: PageRequest[] = [];
	const wait: PageRequest[] = [];
	for (const request of newest.values()) {
		(hasLayout(request.workspaceId) ? apply : wait).push(request);
	}
	return { apply, wait };
}
