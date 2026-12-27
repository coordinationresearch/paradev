import type { PageViewportZoom } from "@superset/shared/page-zoom";

/** Fleet: private pages, as the main process hands them to a window. */
export interface FleetPageSummary {
	page: string;
	title: string;
	/** The newest revision this Mac has; null while every publish is queued. */
	latest: number | null;
	updatedAt: string | null;
}

export interface FleetPageHistory extends FleetPageSummary {
	/** Oldest first. */
	revisions: {
		revision: number;
		publish: string;
		title: string;
		committedAt: string;
	}[];
	/** Publishes with no number yet, oldest first. */
	queued: { publish: string; title: string; queuedAt: string }[];
}

export interface FleetPageView {
	id: string;
	/** This version's own title, which the page's newest may not share. */
	title: string;
	/** A credential: memory only, never saved, logged or reported. */
	url: string;
	revision: number | null;
	publish: string;
}

export type FleetPagesStatus =
	/** `noAnswer`: the service didn't say, so it may well be on. */
	| { on: false; noAnswer?: true }
	/** `ageS`: seconds since this Mac's copy was confirmed; null for never. */
	| { on: true; ageS: number | null };

export type FleetPagesAnswer<T> =
	| { ok: true; value: T }
	| { ok: false; code: string };

export interface FleetPageRead {
	history: FleetPageHistory;
	ageS: number | null;
	/** One process answers every look, so looking often costs little. */
	isFast: boolean;
}

/** A look's answer. Failed or not, it says if the view the window named is still served. */
export type FleetPageLooked = FleetPagesAnswer<FleetPageRead> & {
	serving: boolean;
};

export interface FleetPageOpened {
	history: FleetPageHistory;
	ageS: number | null;
	isFast: boolean;
	view: FleetPageView;
}

interface PageRequestBase {
	workspaceId: string;
	/** Seconds, as Fleet wrote it. */
	at: number;
}

export interface CloudPageRequest extends PageRequestBase {
	/** Null for the Pages list. */
	slug: string | null;
}

/** One version of a private page. It has no slug, so no cloud lookup can take it. */
export interface PrivatePageRequest extends PageRequestBase {
	page: string;
	revision: number;
}

/** A page Fleet asked this app to show in a workspace's right sidebar. */
export type PageRequest = CloudPageRequest | PrivatePageRequest;

/** What a window says it is about to open. */
export type PageClaim = PageRequestBase & { page?: string; revision?: number };

export const isPrivateRequest = (
	request: PageRequest,
): request is PrivatePageRequest => "page" in request;

/** Between the app and the code it runs in a page's frame. */
export const FLEET_PAGE_CHANNEL = "fleet-page";

export type FleetPageMessage = { channel: typeof FLEET_PAGE_CHANNEL } & (
	| { type: "pinch"; viewport: PageViewportZoom }
	/** The user scrolled, clicked or typed in the page. */
	| { type: "touch" }
);

export interface FleetPageRequest {
	channel: typeof FLEET_PAGE_CHANNEL;
	type: "reset-pinch";
}
