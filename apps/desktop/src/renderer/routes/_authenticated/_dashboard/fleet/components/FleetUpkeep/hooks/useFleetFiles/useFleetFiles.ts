import { useEffect, useRef } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import type { AppCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider/collections";
import { getV2PaneLayoutStore } from "renderer/stores/v2-pane-layout-stores";
import { isPrivateRequest, type PageRequest } from "shared/types/fleet-pages";
import { pageShowing, requestsToApply } from "../../../../utils/pageRequests";
import { useQueueRanks } from "../../../../utils/queueRows";
import { useRecentSessionsStore } from "../../../../utils/recentSessions";
import { parseTidyRules, setTidyRules } from "../../../../utils/tidyRules";
import { useWorkspaceTypes } from "../../../../utils/typeMark";
import {
	type LayoutRow,
	openNewSidebar,
	openPage,
} from "../../../../utils/upkeepOps";

const REPORT_MS = 2_000;
/** A row inserted this long after it was made is an old one loading, not a new workspace. */
const NEW_ROW_MS = 2 * 60_000;

function showingNow(rows: Iterable<LayoutRow>): Record<string, boolean> {
	const showing: Record<string, boolean> = {};
	for (const row of rows) {
		const store = getV2PaneLayoutStore(row.workspaceId, "rightPaneLayout");
		const state = store?.getState();
		const sidebar = state
			? {
					version: 1 as const,
					tabs: state.tabs,
					activeTabId: state.activeTabId,
				}
			: row.rightPaneLayout;
		showing[row.workspaceId] = pageShowing({
			open: row.rightSidebarOpen,
			sidebar,
		});
	}
	return showing;
}

/**
 * Fleet's files through main (decisions 6 to 8): the rules, each
 * workspace's type, rank and the user's last message, the page
 * requests main offers this window, a new row's open sidebar, and which
 * workspaces show a page. An offered request waits here until its row
 * exists, then is claimed from main and applied; main says no when a newer
 * request replaced it or another window applied it, and the request drops.
 */
export function useFleetFiles(
	collections: Pick<AppCollections, "workspaceLocalState">,
): void {
	const held = useRef<PageRequest[]>([]);
	const claiming = useRef(new Set<string>());
	const report = electronTrpc.window.reportFleetShown.useMutation();
	const claim = electronTrpc.window.claimFleetPage.useMutation();
	const release = electronTrpc.window.releaseFleetPage.useMutation();
	const main = useRef({ report, claim, release });
	main.current = { report, claim, release };

	const applyOne = async (request: PageRequest) => {
		const { workspaceId, at } = request;
		const won = await main.current.claim
			.mutateAsync(
				isPrivateRequest(request)
					? { workspaceId, at, page: request.page, revision: request.revision }
					: { workspaceId, at },
			)
			.catch(() => null);
		if (won === null) {
			// Main didn't answer: hold it for the next try.
			held.current.push(request);
			return;
		}
		if (!won) return;
		try {
			openPage(collections, request);
		} catch (error) {
			if (isPrivateRequest(request)) {
				console.warn("[fleet-upkeep] a private page request couldn't open");
			} else console.warn("[fleet-upkeep] page request", request, error);
			main.current.release.mutate({ workspaceId, at });
		}
	};

	const applyHeld = useRef(() => {});
	applyHeld.current = () => {
		const { apply, wait } = requestsToApply(held.current, (id) =>
			collections.workspaceLocalState.has(id),
		);
		held.current = wait;
		for (const request of apply) {
			const key = `${request.workspaceId}:${request.at}`;
			if (claiming.current.has(key)) continue;
			claiming.current.add(key);
			void applyOne(request).finally(() => claiming.current.delete(key));
		}
	};

	electronTrpc.window.onFleetRules.useSubscription(undefined, {
		onData: (rules) => setTidyRules(parseTidyRules(rules)),
	});

	electronTrpc.window.onFleetTypes.useSubscription(undefined, {
		onData: (types) => useWorkspaceTypes.getState().setTypes(types),
	});

	electronTrpc.window.onFleetRanks.useSubscription(undefined, {
		onData: (ranks) => useQueueRanks.getState().setRanks(ranks),
	});

	electronTrpc.window.onFleetWrote.useSubscription(undefined, {
		onData: (wrote) => useRecentSessionsStore.getState().merge(wrote),
	});

	electronTrpc.window.onFleetPages.useSubscription(undefined, {
		onData: ({ targetWebContentsId: _, ...request }) => {
			held.current.push(request);
			applyHeld.current();
		},
	});

	useEffect(() => {
		const subscription = collections.workspaceLocalState.subscribeChanges(
			(changes) => {
				const made: string[] = [];
				for (const change of changes) {
					if (change.type !== "insert") continue;
					const createdAt = new Date(change.value.createdAt).getTime();
					if (Date.now() - createdAt < NEW_ROW_MS) {
						made.push(change.value.workspaceId);
					}
				}
				setTimeout(() => {
					for (const workspaceId of made) {
						try {
							openNewSidebar(collections, workspaceId);
						} catch {
							// The row went before this ran.
						}
					}
					applyHeld.current();
				}, 0);
			},
		);
		return () => subscription.unsubscribe();
	}, [collections]);

	useEffect(() => {
		let last = "";
		const tick = () => {
			const showing = showingNow(
				collections.workspaceLocalState.state.values() as Iterable<LayoutRow>,
			);
			const text = JSON.stringify(showing);
			if (text === last) return;
			last = text;
			main.current.report.mutate(showing);
		};
		tick();
		const timer = setInterval(tick, REPORT_MS);
		return () => clearInterval(timer);
	}, [collections]);
}
