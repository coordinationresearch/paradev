import type { PaneTitleSource } from "@superset/panes";
import { fleetPageClient } from "../fleetPageClient";
import { type FleetPageSession, fleetPageSessions } from "../fleetPageSession";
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

	of(workspaceId: string, paneId: string, page: string): PaneTitleSource {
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
