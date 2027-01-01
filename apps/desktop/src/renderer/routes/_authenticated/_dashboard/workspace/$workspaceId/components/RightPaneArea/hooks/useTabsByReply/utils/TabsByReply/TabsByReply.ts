import type { Tab, WorkspaceStore } from "@superset/panes";
import { handledReplies } from "renderer/routes/_authenticated/_dashboard/fleet/utils/handledReplies";
import {
	newestPageTab,
	onTheWayAt,
	pageTabsOf,
	withShown,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/newestPage";
import {
	forgetTouches,
	msUntilIdle,
	READING_MS,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageTouches";
import { privatePageTitles } from "renderer/routes/_authenticated/_dashboard/fleet/utils/privatePageTitles";
import { seenPages } from "renderer/routes/_authenticated/_dashboard/fleet/utils/seenPages";
import {
	type LastReply,
	missingSites,
	tabsByReply,
	waitingPage,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/tabsByReply";
import type { StoreApi } from "zustand/vanilla";
import { browserRuntimeRegistry } from "../../../../../../hooks/usePaneRegistry/components/BrowserPane/browserRuntimeRegistry";
import type { PaneViewerData } from "../../../../../../types";
import { isNewTab } from "../../../../../RightPaneNewTab";

/** While a new turn runs, the reply before it still orders the tabs. */
const lastReplies = new Map<string, LastReply>();

interface Options {
	pages?: ReturnType<typeof privatePageTitles.all>;
	msUntilIdle?: (workspaceId: string) => number;
	/** The user's keyboard is in this pane's website, whose scrolling isn't seen here. */
	isTypingIn?: (paneId: string) => boolean;
}

/**
 * One workspace's right panel: its order, its tabs for the sites of the last
 * reply, and which one comes to the front. That is once the page that waits on the user
 * or the reply's first site, else the page updated last when the user hasn't seen that
 * version. All of it waits
 * until the user has left the panel alone for 30 seconds.
 */
export class TabsByReply {
	private timer: ReturnType<typeof setTimeout> | undefined;
	private isBusy = false;
	private isRunning = false;
	private orderedFor = "";
	private known = new Set<string>();
	/** Once for each version, so a page that can't load never pulls the user back. */
	private readonly broughtForward = new Map<string, number>();
	private readonly pages: ReturnType<typeof privatePageTitles.all>;
	private readonly msUntilIdle: (workspaceId: string) => number;
	private readonly isTypingIn: (paneId: string) => boolean;

	constructor(
		private readonly workspaceId: string,
		private readonly store: StoreApi<WorkspaceStore<PaneViewerData>>,
		options: Options = {},
	) {
		this.pages = options.pages ?? privatePageTitles.all(workspaceId);
		this.msUntilIdle = options.msUntilIdle ?? msUntilIdle;
		this.isTypingIn =
			options.isTypingIn ??
			((paneId) => browserRuntimeRegistry.getFocusedPaneId() === paneId);
	}

	start(): () => void {
		const look = () => this.look();
		const leave = [
			this.pages.subscribe(look),
			this.store.subscribe(look),
			seenPages.subscribe(look),
		];
		this.isRunning = true;
		look();
		return () => {
			this.isRunning = false;
			clearTimeout(this.timer);
			for (const stop of leave) stop();
			forgetTouches(this.workspaceId);
		};
	}

	/** Null while a turn runs or before the first answer. */
	heard(reply: LastReply | null): void {
		if (!reply) return;
		lastReplies.set(this.workspaceId, reply);
		this.look();
	}

	private look(): void {
		if (this.isBusy || !this.isRunning) return;
		clearTimeout(this.timer);
		const plan = this.plan();
		if (!plan) return;
		const wait = this.wait();
		if (wait > 0) {
			this.timer = setTimeout(() => this.look(), wait);
			return;
		}
		this.isBusy = true;
		try {
			plan();
		} finally {
			this.isBusy = false;
		}
	}

	private wait(): number {
		const active = this.store.getState().getActiveTab();
		const isInSite = Object.values(active?.panes ?? {}).some(
			({ id, kind }) => kind === "browser" && this.isTypingIn(id),
		);
		return isInSite ? READING_MS : this.msUntilIdle(this.workspaceId);
	}

	/** What would change now, or null for nothing. */
	private plan(): (() => void) | null {
		const { tabs, activeTabId, setActiveTab } = this.store.getState();
		const listed = this.pages.getSnapshot();
		const pageTabs = pageTabsOf(tabs);
		const isUnlisted = !listed && pageTabs.length > 0;
		const pages = listed ?? [];
		const reply = lastReplies.get(this.workspaceId) ?? null;
		const handledAt = handledReplies.getState().at[this.workspaceId] ?? 0;
		const sendsHim =
			reply && (reply.links.length > 0 || waitingPage(reply, pages) !== null);
		const news = !isUnlisted && sendsHim && reply.at > handledAt;

		const { seen, queued } = seenPages.getState();
		const shown = withShown(queued, pageTabs, this.broughtForward);
		const newest = newestPageTab(pageTabs, pages, seen, shown);
		const version = newest ? `${newest.page}:${newest.version}` : "";
		if (newest && newest.tabId === activeTabId) {
			this.broughtForward.set(version, Date.now());
		}
		const front =
			newest && !this.broughtForward.has(version) ? newest.tabId : null;

		const onTheWay = onTheWayAt(pageTabs, shown);
		const orderFor = [
			reply?.at,
			...pages.map(({ page, updatedAt }) => `${page}@${updatedAt}`),
			...pageTabs
				.filter(({ tabId }) => onTheWay.has(tabId))
				.map(({ page, publish }) => `${page}:${publish}`),
		].join();
		const isNewOrder =
			!isUnlisted &&
			(orderFor !== this.orderedFor ||
				tabs.some(({ id }) => !this.known.has(id)));
		if (!news && !front && !isNewOrder) return null;

		return () => {
			if (news) this.openSites(reply);
			if (!isUnlisted) this.order(orderFor, onTheWay);
			if (newest) this.broughtForward.set(version, Date.now());
			const last = this.store.getState().tabs.at(-1);
			if (news && last) setActiveTab(last.id);
			else if (front) setActiveTab(front);
		};
	}

	private openSites(reply: LastReply): void {
		handledReplies.getState().note(this.workspaceId, reply.at);
		const { tabs, activeTabId, addTab, setActiveTab, removeTab } =
			this.store.getState();
		const isUnused = tabs.every(isNewTab);
		for (const { title, url } of missingSites(tabs, reply)) {
			const data = { url, pageTitle: title, linkedAs: url };
			addTab({ panes: [{ kind: "browser", data }], focus: false });
		}
		if (this.store.getState().tabs.length === tabs.length) return;
		if (isUnused) for (const { id } of tabs) removeTab(id);
		else if (activeTabId) setActiveTab(activeTabId);
	}

	private order(orderFor: string, onTheWay: ReadonlyMap<string, number>): void {
		const { tabs, replaceState } = this.store.getState();
		const reply = lastReplies.get(this.workspaceId) ?? null;
		const pages = this.pages.getSnapshot() ?? [];
		const next = tabsByReply(tabs, pages, reply, onTheWay);
		const isSame = (tab: Tab<PaneViewerData>, index: number) =>
			tab === tabs[index];
		if (!next.every(isSame))
			replaceState((state) => ({ ...state, tabs: next }));
		this.orderedFor = orderFor;
		this.known = new Set(next.map(({ id }) => id));
	}
}
