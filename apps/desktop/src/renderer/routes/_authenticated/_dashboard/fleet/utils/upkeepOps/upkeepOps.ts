import {
	createWorkspaceStore,
	type Pane,
	type WorkspaceState,
} from "@superset/panes";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import { getPaneKey } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/utils/getPaneKey";
import { openFleetPagePaneInStore } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/utils/openFleetPagePaneInStore";
import type { AppCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider/collections";
import { runPaneLayoutOp } from "renderer/routes/_authenticated/utils/runPaneLayoutOp";
import { rememberPaneSelection } from "renderer/stores/pane-selection";
import {
	getV2PaneLayoutStore,
	type PaneLayoutSlot,
} from "renderer/stores/v2-pane-layout-stores";
import {
	isPaneRequest,
	isPrivateRequest,
	type PageRequest,
	type PageVersion,
	type PrivatePageRequest,
	versionOf,
} from "shared/types/fleet-pages";
import type { LiveTerminals } from "../../hooks/liveTerminals";
import { wasOpenedWith } from "../../hooks/openedPanes";
import { panesToClose, type TerminalPaneRef } from "../deadPanes";
import { fleetPageSessions } from "../fleetPageSession";
import { pageTabsOf } from "../newestPage";
import { isReading } from "../pageTouches";
import { type PanePlace, placeOf, withPaneRestored } from "../panePlaces";
import { privatePageTitles } from "../privatePageTitles";
import { noteUnseen } from "../seenPages";
import type { TidyRules } from "../tidyRules";

type Layout = WorkspaceState<PaneViewerData>;
type Collections = Pick<AppCollections, "workspaceLocalState">;

export interface LayoutRow {
	workspaceId: string;
	paneLayout?: Layout;
	rightPaneLayout?: Layout;
	rightSidebarOpen?: boolean;
}

const SLOTS: readonly PaneLayoutSlot[] = ["paneLayout", "rightPaneLayout"];
const KEEP_PLACE_MS = 24 * 60 * 60_000;

/** A pane the fork closed, kept a day under its terminal's ID. */
export interface ClosedPane {
	workspaceId: string;
	hostId: string;
	slot: PaneLayoutSlot;
	place: PanePlace<PaneViewerData>;
	closedAt: number;
}

export interface UpkeepEnv {
	collections: Collections;
	rows: () => Iterable<LayoutRow>;
	hostOf: (workspaceId: string) => string | undefined;
	live: LiveTerminals;
	/** By terminal ID. */
	closed: Map<string, ClosedPane>;
	/**
	 * Every pane in a saved layout at the first pass. A pane that shows up in
	 * a closed workspace's layout later is new, like one made in an open one.
	 */
	savedAtStart: Set<string> | null;
}

function layoutOf(row: LayoutRow, slot: PaneLayoutSlot): Layout | undefined {
	const store = getV2PaneLayoutStore(row.workspaceId, slot);
	if (!store) return row[slot];
	const { tabs, activeTabId } = store.getState();
	return { version: 1, tabs, activeTabId };
}

const terminalOf = (pane: Pane<PaneViewerData>): string | null =>
	pane.kind === "terminal"
		? ((pane.data as { terminalId?: string }).terminalId ?? null)
		: null;

/** Whether `paneId` is the front pane of the workspace's mounted main area. */
export function isFrontPane(workspaceId: string, paneId: string): boolean {
	const store = getV2PaneLayoutStore(workspaceId, "paneLayout");
	if (!store) return false;
	const { tabs, activeTabId } = store.getState();
	return tabs.find((t) => t.id === activeTabId)?.activePaneId === paneId;
}

/**
 * Closes every terminal pane, in every workspace's layout, whose terminal
 * the dead-pane rule calls gone, recording each one's place first. Returns the
 * workspaces whose front pane closed.
 */
export function closeDeadPanes(
	env: UpkeepEnv,
	{
		lookedAt,
		rules,
		now,
	}: { lookedAt: ReadonlySet<string>; rules: TidyRules; now: number },
): string[] {
	const refs: (TerminalPaneRef & {
		slot: PaneLayoutSlot;
		layout: Layout;
	})[] = [];
	const first = env.savedAtStart === null;
	const savedAtStart = env.savedAtStart ?? new Set<string>();
	env.savedAtStart = savedAtStart;
	let rowCount = 0;
	for (const row of env.rows()) {
		rowCount++;
		const hostId = env.hostOf(row.workspaceId);
		if (!hostId) continue;
		for (const slot of SLOTS) {
			const layout = layoutOf(row, slot);
			if (!layout) continue;
			const store = getV2PaneLayoutStore(row.workspaceId, slot);
			for (const tab of layout.tabs) {
				for (const pane of Object.values(tab.panes)) {
					const terminalId = terminalOf(pane);
					if (!terminalId) continue;
					if (first) savedAtStart.add(pane.id);
					refs.push({
						workspaceId: row.workspaceId,
						hostId,
						paneId: pane.id,
						terminalId,
						saved: store
							? wasOpenedWith(store, pane.id)
							: savedAtStart.has(pane.id),
						slot,
						layout,
					});
				}
			}
		}
	}
	// No rows yet: the layouts haven't loaded, so wait to note what was saved.
	if (first && rowCount === 0) env.savedAtStart = null;
	const dead = panesToClose({
		panes: refs,
		hosts: env.live.hosts(),
		lookedAt,
		rules,
	});
	const frontClosed = new Set<string>();
	for (const pane of dead as typeof refs) {
		const place = placeOf(pane.layout, pane.paneId);
		const wasFront = isFrontPane(pane.workspaceId, pane.paneId);
		try {
			runPaneLayoutOp(env.collections, pane.workspaceId, {
				type: "close",
				paneId: pane.paneId,
			});
		} catch {
			continue;
		}
		if (place) {
			env.closed.set(pane.terminalId, {
				workspaceId: pane.workspaceId,
				hostId: pane.hostId,
				slot: pane.slot,
				place,
				closedAt: now,
			});
		}
		if (wasFront) frontClosed.add(pane.workspaceId);
	}
	for (const [terminalId, closed] of env.closed) {
		if (now - closed.closedAt > KEEP_PLACE_MS) env.closed.delete(terminalId);
	}
	return [...frontClosed];
}

function updateSlot(
	collections: Collections,
	workspaceId: string,
	slot: PaneLayoutSlot,
	change: (layout: Layout) => Layout | null,
	whenUnset?: Layout,
): boolean {
	const store = getV2PaneLayoutStore(workspaceId, slot);
	if (store) {
		const { tabs, activeTabId } = store.getState();
		const next = change({ version: 1, tabs, activeTabId });
		if (next) store.getState().replaceState(next);
		return next !== null;
	}
	const row = collections.workspaceLocalState.get(workspaceId) as
		| LayoutRow
		| undefined;
	const layout = row && (row[slot] ?? whenUnset);
	if (!layout) return false;
	const next = change(layout);
	if (!next) return false;
	collections.workspaceLocalState.update(workspaceId, (draft) => {
		(draft as LayoutRow)[slot] = next;
	});
	rememberPaneSelection(
		slot === "paneLayout" ? workspaceId : `${workspaceId}:${slot}`,
		next,
	);
	return true;
}

/**
 * Puts back each pane the fork closed whose terminal a reading taken since
 * lists again, in its old place, so a pane closed on a wrong reading comes
 * back where it was rather than at the end of the row.
 */
export function restorePanes(env: UpkeepEnv): void {
	for (const [terminalId, closed] of env.closed) {
		const readings = env.live.readings(closed.hostId);
		const back = readings.some(
			(r) => r.at > closed.closedAt && r.ids.has(terminalId),
		);
		if (!back) continue;
		env.closed.delete(terminalId);
		updateSlot(env.collections, closed.workspaceId, closed.slot, (layout) =>
			withPaneRestored(
				layout,
				closed.place,
				(pane) => terminalOf(pane) === terminalId,
			),
		);
	}
}

const EMPTY_LAYOUT: Layout = { version: 1, tabs: [], activeTabId: null };

/**
 * Opens a private page in the sidebar of the workspace it names, as a pane no
 * cloud lookup reads: the version asked for, else its newest.
 */
export function openPrivatePage(
	collections: Collections,
	{
		workspaceId,
		page,
		title,
		version,
		waitsForReader = false,
	}: Pick<PrivatePageRequest, "workspaceId" | "page" | "title"> & {
		version?: PageVersion;
		/** Behind the page the user's reading, whose place it takes once the user stops. */
		waitsForReader?: boolean;
	},
): void {
	const row = collections.workspaceLocalState.get(workspaceId) as
		| LayoutRow
		| undefined;
	if (!row) throw new Error("This workspace has no layout here yet");
	if (title) privatePageTitles.announce(workspaceId, page, title);
	let paneId: string | undefined;
	updateSlot(
		collections,
		workspaceId,
		"rightPaneLayout",
		(layout) => {
			const store = createWorkspaceStore<PaneViewerData>({
				initialState: layout,
				getPaneKey,
			});
			const known = pageTabsOf(layout.tabs).find((tab) => tab.page === page);
			if (waitsForReader) noteUnseen(page, known?.revision);
			openFleetPagePaneInStore(store, page, version);
			const { tabs, activeTabId, getActivePane } = store.getState();
			paneId = getActivePane()?.pane.id;
			const reading = layout.activeTabId;
			const isBehind =
				waitsForReader &&
				isReading(workspaceId) &&
				tabs.some(({ id }) => id === reading);
			return {
				version: 1,
				tabs,
				activeTabId: isBehind ? reading : activeTabId,
			};
		},
		EMPTY_LAYOUT,
	);
	if (!row.rightSidebarOpen) {
		runPaneLayoutOp(collections, workspaceId, { type: "sidebar", open: true });
	}
	// A pane on screen turns to it now, so an answer still on its way to an
	// older choice can't save that one over this.
	const session = paneId && fleetPageSessions.getState()[paneId];
	if (session) {
		const choice = { ...version, follows: true };
		void session.want(choice, { isRequested: waitsForReader });
	}
	privatePageTitles.refresh(workspaceId);
}

/** Opens a requested page (or the Pages list), browser or file in the workspace's sidebar. */
export function openPage(collections: Collections, request: PageRequest): void {
	if (isPrivateRequest(request)) {
		const { workspaceId, page, title } = request;
		openPrivatePage(collections, {
			workspaceId,
			page,
			title,
			version: versionOf(request),
			waitsForReader: true,
		});
		return;
	}
	if (isPaneRequest(request)) {
		runPaneLayoutOp(collections, request.workspaceId, {
			type: "open",
			...request.pane,
			...(request.background && { background: true }),
		});
		return;
	}
	runPaneLayoutOp(collections, request.workspaceId, {
		type: "open",
		tool: "pages",
		...(request.slug ? { slug: request.slug } : {}),
	});
}

/** A row the app just made gets its sidebar open. */
export function openNewSidebar(
	collections: Collections,
	workspaceId: string,
): void {
	runPaneLayoutOp(collections, workspaceId, { type: "sidebar", open: true });
}
