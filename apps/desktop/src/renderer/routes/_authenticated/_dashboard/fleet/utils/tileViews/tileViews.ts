import type { WorkspaceState } from "@superset/panes";
import {
	type BrowserPaneData,
	FLEET_PAGE_PANE_KIND,
	type FleetPagePaneData,
	type PagePaneData,
	type PagesListPaneData,
	type PaneViewerData,
} from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { Stage } from "../queue";

export type PageSource =
	| { kind: "private"; page: string }
	| { kind: "cloud"; slug: string; pageId?: string };

interface ChatView {
	kind: "chat";
	key: "chat";
}
export interface PageView {
	kind: "page";
	key: string;
	title: string;
	source: PageSource;
}
export interface SiteView {
	kind: "site";
	key: string;
	title: string;
	paneId: string;
	url: string;
}
/** One thing a tile can show. `key` is safe to save: it holds no title or address. */
export type TileView = ChatView | PageView | SiteView;

export const CHAT_VIEW: ChatView = { kind: "chat", key: "chat" };

type Layout = WorkspaceState<PaneViewerData> | undefined;
type Pane = WorkspaceState<PaneViewerData>["tabs"][number]["panes"][string];

export const siteKey = (paneId: string) => `site:${paneId}`;

const UNTITLED = "Page";

function keyOf(source: PageSource): string {
	return source.kind === "private"
		? `private:${source.page}`
		: `cloud:${source.slug}`;
}

export function sourceOfKey(key: string | null | undefined): PageSource | null {
	if (key?.startsWith("private:")) {
		return { kind: "private", page: key.slice("private:".length) };
	}
	if (key?.startsWith("cloud:")) {
		return { kind: "cloud", slug: key.slice("cloud:".length) };
	}
	return null;
}

function pageOfPane(
	pane: Pane,
): { source: PageSource; title?: string } | undefined {
	if (pane.kind === FLEET_PAGE_PANE_KIND) {
		const { page } = pane.data as FleetPagePaneData;
		return { source: { kind: "private", page } };
	}
	const data =
		pane.kind === "page"
			? (pane.data as PagePaneData)
			: pane.kind === "pages-list"
				? (pane.data as PagesListPaneData).page
				: undefined;
	return (
		data && {
			source: { kind: "cloud", slug: data.slug, pageId: data.pageId },
			title: data.title,
		}
	);
}

function siteOfPane(pane: Pane): SiteView | null {
	if (pane.kind !== "browser") return null;
	const { url, pageTitle } = pane.data as BrowserPaneData;
	if (!url || url === "about:blank") return null;
	return {
		kind: "site",
		key: siteKey(pane.id),
		title: pageTitle || url.replace(/^https?:\/\/(www\.)?/, ""),
		paneId: pane.id,
		url,
	};
}

/** The pane that holds a view, to bring it forward when its session opens. */
export function viewPane(layout: Layout, key: string): string | null {
	const pane = (layout?.tabs ?? [])
		.flatMap(({ panes }) => Object.values(panes))
		.find((pane) => {
			const page = pageOfPane(pane);
			return page ? keyOf(page.source) === key : siteOfPane(pane)?.key === key;
		});
	return pane?.id ?? null;
}

const timeOf = (at: Date | string | null | undefined) =>
	at ? new Date(at).getTime() : 0;

/**
 * What a session has to show: its chat, the pages, the websites. Pages are the
 * ones open in its tabs and its newest one, so a page the user closed stays closed
 * and one an agent just published is there. `keep` is the page on screen and the
 * one a flip goes back to, which a newer one doesn't take away. A deleted one goes: `isWhole` says
 * which lists hold every page, so a page missing there is gone.
 */
export function listTileViews({
	layouts,
	privatePages,
	cloudPages,
	isWhole,
	keep,
}: {
	layouts: readonly Layout[];
	privatePages: readonly {
		page: string;
		title: string;
		updatedAt: string | null;
	}[];
	cloudPages: readonly {
		id: string;
		slug: string;
		title: string;
		updatedAt: Date | string;
	}[];
	isWhole: Readonly<Record<PageSource["kind"], boolean>>;
	keep: readonly (string | null | undefined)[];
}): TileView[] {
	const known = [
		...privatePages.map(({ page, title, updatedAt }) => ({
			source: { kind: "private", page } as PageSource,
			title,
			at: timeOf(updatedAt),
		})),
		...cloudPages.map(({ id, slug, title, updatedAt }) => ({
			source: { kind: "cloud", slug, pageId: id } as PageSource,
			title,
			at: timeOf(updatedAt),
		})),
	].sort((a, b) => b.at - a.at);
	const knownByKey = new Map(known.map((page) => [keyOf(page.source), page]));

	const panes = layouts.flatMap((layout) =>
		(layout?.tabs ?? []).flatMap((tab) => Object.values(tab.panes)),
	);
	const pages = new Map<string, PageView & { at: number }>();
	for (const page of [
		...known.slice(0, 1),
		...panes.map(pageOfPane).reverse(),
		...keep.map((key) => {
			const source = sourceOfKey(key);
			const isGone =
				source && isWhole[source.kind] && !knownByKey.has(keyOf(source));
			return source && !isGone ? { source, title: undefined } : null;
		}),
	]) {
		if (!page) continue;
		const key = keyOf(page.source);
		const match = knownByKey.get(key);
		if (pages.has(key)) continue;
		pages.set(key, {
			kind: "page",
			key,
			title: match?.title || page.title || UNTITLED,
			source: match?.source ?? page.source,
			at: match?.at ?? 0,
		});
	}

	const sites = new Map(
		panes.flatMap((pane) => {
			const site = siteOfPane(pane);
			return site ? [[site.key, site] as const] : [];
		}),
	);
	return [
		CHAT_VIEW,
		...[...pages.values()]
			.sort((a, b) => b.at - a.at)
			.map(({ at: _, ...page }) => page),
		...sites.values(),
	];
}

/** A session that wants a look opens on its page, every other on its chat. */
export function openingView(
	views: readonly TileView[],
	stage: Stage,
): TileView {
	const page =
		stage === "review" || stage === "peek"
			? views.find((view) => view.kind === "page")
			: undefined;
	return page ?? CHAT_VIEW;
}

export function steppedView(
	views: readonly TileView[],
	key: string,
	step: 1 | -1,
): TileView {
	const index = Math.max(
		0,
		views.findIndex((view) => view.key === key),
	);
	return views[(index + step + views.length) % views.length] ?? CHAT_VIEW;
}

/** The chat's other side: the page or website the user had there last, else the first. */
export function flippedView(
	views: readonly TileView[],
	key: string,
	last: string | null,
): TileView {
	if (key !== CHAT_VIEW.key) return CHAT_VIEW;
	return views.find((view) => view.key === last) ?? views[1] ?? CHAT_VIEW;
}
