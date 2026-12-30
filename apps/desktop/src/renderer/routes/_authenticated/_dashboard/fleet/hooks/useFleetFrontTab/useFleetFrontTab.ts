import type { WorkspaceStore } from "@superset/panes";
import { useWorkspaceClient } from "@superset/workspace-client";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { getTerminalBackgroundMarkerIdsKey } from "renderer/lib/terminal/terminal-background-intents";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import { parseAttachedTerminalIdsKey } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/utils/backgroundTerminals";
import { isTerminalReplacementCancelled } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/utils/cancelledTerminalReplacements";
import { isTerminalClosing } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/utils/closingTerminals";
import { useCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider";
import type { StoreApi } from "zustand";
import {
	type AgentBinding,
	agentsHavePanes,
	frontTab,
	type LiveTerminal,
} from "../../utils/frontTab";
import { keepFrontTab } from "../../utils/keepFrontTab";
import { tidyRules } from "../../utils/tidyRules";
import { noteOpenedPanes } from "../openedPanes";
import { onFrontTabRequest } from "./frontTabRequests";

type Store = StoreApi<WorkspaceStore<PaneViewerData>>;

const POLL_MS = 100;
/** The longest an open waits for reconcile's tabs: its own poll period. */
const RECONCILE_CAP_MS = 15_000;

const front = (store: Store) => {
	const { tabs, activeTabId } = store.getState();
	const paneId = tabs.find((t) => t.id === activeTabId)?.activePaneId ?? null;
	return `${activeTabId ?? ""}\n${paneId ?? ""}`;
};

const layoutOf = (store: Store) => {
	const { tabs, activeTabId } = store.getState();
	return { version: 1 as const, tabs, activeTabId };
};

/** Upstream's reconcile has answered once since `since`; an error doesn't count. */
function reconciledSince(
	queryClient: QueryClient,
	workspaceId: string,
	since: number,
): boolean {
	return queryClient
		.getQueryCache()
		.findAll({
			predicate: ({ queryKey }) =>
				queryKey[0] === "chat-v3" &&
				queryKey[2] === "agentTabs" &&
				queryKey[3] === workspaceId,
		})
		.some(
			({ state }) =>
				state.fetchStatus === "idle" &&
				state.status === "success" &&
				state.dataUpdatedAt > since,
		);
}

/** Terminals upstream keeps without a tab, as its reconcile reads them. */
function hiddenIn(workspaceId: string): (terminalId: string) => boolean {
	const backgrounded = new Set(
		parseAttachedTerminalIdsKey(getTerminalBackgroundMarkerIdsKey(workspaceId)),
	);
	return (terminalId) =>
		backgrounded.has(terminalId) ||
		isTerminalClosing(terminalId) ||
		isTerminalReplacementCancelled(terminalId);
}

/** Stores whose open already had its decision: one per workspace open. */
const decidedOpens = new WeakSet<Store>();

/**
 * Once per open: when the front tab is a dead pane, an idle
 * shell or the setup tab, bring the agent forward. On an open it waits until
 * reconcile has answered and every live agent the lists name has a pane, up
 * to 15 s. Dropped if the user changes the tab or pane, or types, first; run again
 * only when the fork closes the front pane.
 */
export function useFleetFrontTab({
	store,
	rightStore,
	workspaceId,
	isLayoutReady,
}: {
	store: Store;
	rightStore: Store;
	workspaceId: string;
	isLayoutReady: boolean;
}): void {
	const collections = useCollections();
	const row = collections.workspaceLocalState.get(workspaceId);
	noteOpenedPanes(store, row?.paneLayout, isLayoutReady);
	noteOpenedPanes(rightStore, row?.rightPaneLayout, isLayoutReady);

	// Read through a ref: a host URL change mid-open must not restart the
	// decision and forget the user's click or typing.
	const { hostUrl } = useWorkspaceClient();
	const hostUrlRef = useRef(hostUrl);
	hostUrlRef.current = hostUrl;
	const queryClient = useQueryClient();
	const decideRef = useRef<((onOpen: boolean) => void) | null>(null);

	useEffect(() => {
		const stops = new Set<() => void>();

		const decide = (onOpen: boolean) => {
			const startedAt = Date.now();
			const giveUpAt = startedAt + tidyRules().openWindowMs;
			const capAt = startedAt + RECONCILE_CAP_MS;
			let was = front(store);
			let hadTab = store.getState().activeTabId !== null;
			let dropped = false;
			const offStore = store.subscribe(() => {
				const now = front(store);
				if (now === was) return;
				// Reconcile picks the first tab of a workspace that opened empty.
				if (!hadTab) {
					hadTab = store.getState().activeTabId !== null;
					was = now;
					return;
				}
				dropped = true;
			});
			const onKey = () => {
				dropped = true;
			};
			window.addEventListener("keydown", onKey, true);
			let poll: ReturnType<typeof setTimeout> | null = null;
			const stop = () => {
				offStore();
				window.removeEventListener("keydown", onKey, true);
				if (poll) clearTimeout(poll);
				stops.delete(stop);
			};
			stops.add(stop);

			const decideWith = (
				sessions: readonly (LiveTerminal & { exited?: boolean })[],
				bindings: readonly AgentBinding[],
			) => {
				const terminals = sessions.filter((s) => !s.exited);
				const isHidden = hiddenIn(workspaceId);
				const apply = () => {
					poll = null;
					if (!stops.has(stop)) return;
					if (dropped) return stop();
					const ready =
						!onOpen ||
						(reconciledSince(queryClient, workspaceId, startedAt) &&
							agentsHavePanes({
								layouts: [layoutOf(store), layoutOf(rightStore)],
								terminals,
								bindings,
								isHidden,
							}));
					if (!ready && Date.now() < capAt) {
						poll = setTimeout(apply, POLL_MS);
						return;
					}
					const state = store.getState();
					const target = frontTab({
						layout: layoutOf(store),
						terminals,
						bindings,
						rules: tidyRules(),
					});
					stop();
					if (!target) return;
					state.setActiveTab(target.tabId);
					state.setActivePane(target);
				};
				apply();
			};

			const fetchLists = () => {
				poll = null;
				if (!stops.has(stop)) return;
				if (dropped || Date.now() > giveUpAt) return stop();
				const url = hostUrlRef.current;
				if (!url) {
					poll = setTimeout(fetchLists, POLL_MS);
					return;
				}
				const client = getHostServiceClientByUrl(url);
				Promise.all([
					client.terminal.list.query({ workspaceId }),
					client.terminalAgents.listByWorkspace.query({ workspaceId }),
				])
					.then(([{ sessions }, bindings]) => {
						if (Date.now() > giveUpAt) return stop();
						decideWith(sessions, bindings);
					})
					.catch(() => stop());
			};
			fetchLists();
		};

		decideRef.current = decide;
		const off = onFrontTabRequest((id) => {
			if (id === workspaceId) decide(false);
		});
		return () => {
			decideRef.current = null;
			off();
			for (const stop of [...stops]) stop();
		};
	}, [store, rightStore, workspaceId, queryClient]);

	useEffect(
		() => keepFrontTab(collections, workspaceId, store),
		[collections, workspaceId, store],
	);

	useEffect(() => {
		if (!isLayoutReady || decidedOpens.has(store)) return;
		decidedOpens.add(store);
		decideRef.current?.(true);
	}, [store, isLayoutReady]);
}
