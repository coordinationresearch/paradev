import type { PaneTitleSource } from "@superset/panes";
import type { FleetPageSummary } from "shared/types/fleet-pages";
import { fleetPageClient } from "../fleetPageClient";
import { type FleetPageSession, fleetPageSessions } from "../fleetPageSession";
import { pageName } from "../pageIcon";
import {
	PrivatePageList,
	type PrivatePageListClient,
} from "../privatePageList";

const REFRESH_MS = 60_000;
/** A tab lets go and takes hold again whenever its pane changes. */
const FORGET_MS = 5_000;

interface WorkspaceTitles {
	list: PrivatePageList;
	holds: number;
	refresh: ReturnType<typeof setInterval> | null;
	forget: ReturnType<typeof setTimeout> | null;
}

/**
 * Fleet: the titles private page tabs show. A pane that has opened knows its
 * version's title; a tab that hasn't been opened since the app started takes it
 * from the workspace's list. Titles stay in memory, never in the saved tabs.
 */
export class PrivatePageTitles {
	private readonly workspaces = new Map<string, WorkspaceTitles>();

	constructor(private readonly client: PrivatePageListClient) {}

	/** The title without its emoji, which `whole` keeps for the page's icon. */
	of(workspaceId: string, paneId: string, page: string): PaneTitleSource {
		const { getSnapshot, subscribe } = this.whole(workspaceId, paneId, page);
		return {
			getSnapshot: () => {
				const title = getSnapshot();
				return title === undefined ? undefined : pageName(title);
			},
			subscribe,
		};
	}

	whole(workspaceId: string, paneId: string, page: string): PaneTitleSource {
		return {
			getSnapshot: () => {
				const shown = fleetPageSessions.getState()[paneId]?.store.getState();
				if (shown?.phase === "off") return undefined;
				const listed = this.workspaces
					.get(workspaceId)
					?.list.store.getState()
					.pages?.find((row) => row.page === page);
				return shown?.view?.title ?? listed?.title ?? shown?.history?.title;
			},
			subscribe: (onChange) => {
				const letGo = this.hold(workspaceId, onChange);
				let session: FleetPageSession | undefined;
				let leave = () => {};
				const follow = () => {
					const next = fleetPageSessions.getState()[paneId];
					if (next === session) return;
					leave();
					session = next;
					leave = next?.store.subscribe(onChange) ?? (() => {});
					onChange();
				};
				follow();
				const unfollow = fleetPageSessions.subscribe(follow);
				return () => {
					unfollow();
					leave();
					letGo();
				};
			},
		};
	}

	/** A page as the workspace's list has it: its newest version and when that was made. */
	listed(
		workspaceId: string,
		page: string,
	): {
		getSnapshot: () => FleetPageSummary | undefined;
		subscribe: (onChange: () => void) => () => void;
	} {
		return {
			getSnapshot: () =>
				this.workspaces
					.get(workspaceId)
					?.list.store.getState()
					.pages?.find((row) => row.page === page),
			subscribe: (onChange) => this.hold(workspaceId, onChange),
		};
	}

	/** Every page of a workspace, while something subscribes; null before the first answer. */
	all(workspaceId: string): {
		getSnapshot: () => FleetPageSummary[] | null;
		subscribe: (onChange: () => void) => () => void;
	} {
		return {
			getSnapshot: () =>
				this.workspaces.get(workspaceId)?.list.store.getState().pages ?? null,
			subscribe: (onChange) => this.hold(workspaceId, onChange),
		};
	}

	/** Looks again now, for a page just published. */
	refresh(workspaceId: string): void {
		void this.workspaces.get(workspaceId)?.list.refresh();
	}

	/** Keeps a workspace's list current while any of its tabs needs it. */
	private hold(workspaceId: string, onChange: () => void): () => void {
		const titles = this.workspaces.get(workspaceId) ?? {
			list: new PrivatePageList(this.client, workspaceId),
			holds: 0,
			refresh: null,
			forget: null,
		};
		this.workspaces.set(workspaceId, titles);
		const { list } = titles;
		titles.holds += 1;
		if (titles.forget) clearTimeout(titles.forget);
		titles.forget = null;
		if (!titles.refresh) {
			void list.refresh();
			titles.refresh = setInterval(() => void list.refresh(), REFRESH_MS);
		}
		const leave = list.store.subscribe(onChange);
		return () => {
			leave();
			titles.holds -= 1;
			if (titles.holds > 0) return;
			titles.forget = setTimeout(() => {
				if (titles.refresh) clearInterval(titles.refresh);
				list.forget();
				this.workspaces.delete(workspaceId);
			}, FORGET_MS);
		};
	}
}

export const privatePageTitles = new PrivatePageTitles(fleetPageClient);
