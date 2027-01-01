import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import type { UseHostWorkspacesResult } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import type { AppCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider/collections";
import {
	getV2PaneLayoutStore,
	type PaneLayoutSlot,
} from "renderer/stores/v2-pane-layout-stores";
import { liveTerminals } from "../../../../hooks/liveTerminals";
import { requestFrontTab } from "../../../../hooks/useFleetFrontTab/frontTabRequests";
import {
	forgetLookedAt,
	shareLookedAt,
} from "../../../../utils/sharedLookedAt";
import { tidyRules } from "../../../../utils/tidyRules";
import {
	type ClosedPane,
	closeDeadPanes,
	type LayoutRow,
	restorePanes,
	type UpkeepEnv,
} from "../../../../utils/upkeepOps";

const PASS_MS = 10_000;
const ON_SCREEN = /^\/workspace\/([^/]+)/;

function activePane(workspaceId: string, slot: PaneLayoutSlot): string | null {
	const store = getV2PaneLayoutStore(workspaceId, slot);
	if (!store) return null;
	const { tabs, activeTabId } = store.getState();
	return tabs.find((t) => t.id === activeTabId)?.activePaneId ?? null;
}

function windowStorage(): Storage | null {
	try {
		return window.localStorage;
	} catch {
		return null;
	}
}

/**
 * The dead-pane close, for every workspace's layout, on each new reading and
 * every 10 s; and the restore of a pane closed in error.
 */
export function useDeadPaneClose(
	collections: Pick<AppCollections, "workspaceLocalState">,
	readWorkspaces: () => UseHostWorkspacesResult,
): void {
	const router = useRouter();

	useEffect(() => {
		const closed = new Map<string, ClosedPane>();
		const env: UpkeepEnv = {
			collections,
			rows: () =>
				collections.workspaceLocalState.state.values() as Iterable<LayoutRow>,
			hostOf: (id) => readWorkspaces().findWorkspace(id)?.hostId,
			live: liveTerminals,
			closed,
			savedAtStart: null,
		};
		const windowKey = crypto.randomUUID();
		// What this window shows the user while it has focus, joined with what the
		// other windows wrote in the last 30 s.
		const lookedAt = () => {
			const own = shownHere();
			const storage = windowStorage();
			if (!storage) return own;
			return shareLookedAt({ storage, windowKey, own, now: Date.now() });
		};
		const shownHere = () => {
			const ids = new Set<string>();
			if (!document.hasFocus()) return ids;
			const match = ON_SCREEN.exec(router.state.location.pathname);
			const workspaceId = match?.[1];
			if (!workspaceId) return ids;
			const main = activePane(workspaceId, "paneLayout");
			if (main) ids.add(main);
			const row = collections.workspaceLocalState.get(workspaceId);
			const side = row?.rightSidebarOpen
				? activePane(workspaceId, "rightPaneLayout")
				: null;
			if (side) ids.add(side);
			return ids;
		};
		let queued = false;
		const pass = () => {
			queued = false;
			restorePanes(env);
			const front = closeDeadPanes(env, {
				lookedAt: lookedAt(),
				rules: tidyRules(),
				now: Date.now(),
			});
			for (const workspaceId of front) requestFrontTab(workspaceId);
		};
		const soon = () => {
			if (queued) return;
			queued = true;
			setTimeout(pass, 0);
		};
		const off = liveTerminals.subscribe(soon);
		const timer = setInterval(pass, PASS_MS);
		const forget = () => {
			const storage = windowStorage();
			if (storage) forgetLookedAt(storage, windowKey);
		};
		window.addEventListener("beforeunload", forget);
		return () => {
			off();
			clearInterval(timer);
			window.removeEventListener("beforeunload", forget);
			forget();
		};
	}, [collections, readWorkspaces, router]);
}
