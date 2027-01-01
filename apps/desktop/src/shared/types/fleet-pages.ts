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
	/** Its scripts run, so it can save values. */
	scripts?: boolean;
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

/** How this Mac's copying from the Mac that keeps the pages goes. */
export interface FleetPageCopy {
	isCopying: boolean;
	/** Why the last try failed. */
	code: string | null;
	/** Epoch ms when the two last matched; null for never. */
	confirmedAt: number | null;
}

/** A look's answer. Failed or not, it says if the view the window named is still served. */
export type FleetPageLooked = FleetPagesAnswer<FleetPageRead> & {
	serving: boolean;
	/** Not there from a service that doesn't say. */
	copy?: FleetPageCopy;
};

export interface FleetPageOpened {
	history: FleetPageHistory;
	ageS: number | null;
	isFast: boolean;
	view: FleetPageView;
}

/** ParaDev's codes, which a page's own code reads. */
export type FleetPageStorageCode =
	| "quota_exceeded"
	| "rate_limited"
	| "invalid"
	| "unavailable"
	| "revoked";

export type FleetPageStorageAnswer<T> =
	| { ok: true; value: T }
	| { ok: false; code: FleetPageStorageCode };

/** A value goes between processes as JSON text: superjson refuses some names in an object. */
export interface FleetPageValue {
	key: string;
	json: string;
	updatedAt: string | number;
}

export interface FleetPageChoices {
	writable: boolean;
	/** A session waits for the user's press. */
	waiting: boolean;
	/** Writes that wait on this Mac. */
	unsent: number;
	values: FleetPageValue[];
	/** What differs from the user's last Send. */
	changes: FleetPageChange[];
}

/** `json` is null for a value the page removed. */
export interface FleetPageChange {
	key: string;
	json: string | null;
}

export const MAX_PAGE_KEY_LENGTH = 128;
export const MAX_PAGE_VALUE_BYTES = 64 * 1024;
export const MAX_PAGE_KEYS = 500;

/** One of a page's pictures, small enough for a card. */
export interface FleetPagePicture {
	/** A data URL: memory only, as the page is private. */
	src: string;
	/** "" for a picture that stands alone. */
	label: "" | "Before" | "After";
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

/** A version by its number, or by its publish while it has none. */
export type PageVersion =
	| { revision: number; publish?: undefined }
	| { publish: string; revision?: undefined };

/** One version of a private page. It has no slug, so no cloud lookup can take it. */
export type PrivatePageRequest = PageRequestBase & {
	page: string;
	/**
	 * There for a publish whose files may not be on this Mac yet. Memory only,
	 * never saved, logged or reported.
	 */
	title?: string;
} & PageVersion;

/** What `panes open browser` or `panes open file` on another Mac asked for. */
export type SidebarPane =
	| { tool: "browser"; url: string }
	/** `path` is absolute, on the workspace's own Mac. */
	| { tool: "file"; path: string; line?: number };

/** Fleet: a pane an agent on a worker opened, for the app the user looks at. */
export interface SidebarPaneRequest extends PageRequestBase {
	pane: SidebarPane;
	/** Adds the tab without showing the sidebar or changing its active tab. */
	background?: true;
}

/** A page or pane Fleet asked this app to show in a workspace's right sidebar. */
export type PageRequest =
	| CloudPageRequest
	| PrivatePageRequest
	| SidebarPaneRequest;

/** What a window says it is about to open. */
export type PageClaim = PageRequestBase & {
	page?: string;
	revision?: number;
	publish?: string;
};

/** The one of the two that names it, and nothing else. */
export const versionOf = (named: PageVersion): PageVersion =>
	named.publish === undefined
		? { revision: named.revision }
		: { publish: named.publish };

export const isPrivateRequest = (
	request: PageRequest,
): request is PrivatePageRequest => "page" in request;

export const isPaneRequest = (
	request: PageRequest,
): request is SidebarPaneRequest => "pane" in request;

/** Between the app and the code it runs in a page's frame. */
export const FLEET_PAGE_CHANNEL = "fleet-page";

export type FleetPageMessage = { channel: typeof FLEET_PAGE_CHANNEL } & (
	| { type: "pinch"; viewport: PageViewportZoom }
	/** The page can take a "top-inset". */
	| { type: "ready" }
	/** The page now keeps this much of its top clear. */
	| { type: "top-inset"; px: number }
	/** The page has no ground of its own now, or has it back. */
	| { type: "glass"; isClear: boolean }
	/** The user scrolled, clicked, selected or typed in it. */
	| { type: "touched" }
	/** It has Send's shortcut, and its scripts have saved what they save for it. */
	| { type: "heard" }
	/** The user's first click or key since. */
	| { type: "acted" }
);

export type FleetPageRequest = { channel: typeof FLEET_PAGE_CHANNEL } & (
	| { type: "reset-pinch" }
	| { type: "top-inset"; px: number }
	/** The theme of the glass behind the page; null for none. */
	| { type: "glass"; theme: "dark" | "light" | null }
	/** The user pressed it while the pane had the keyboard. */
	| { type: "scroll"; key: PageScrollKey }
	/** The user pressed Send's shortcut: save what the user's typing, and the picks the user left. */
	| { type: "send" }
);

export const PAGE_SCROLL_KEYS = [
	"ArrowUp",
	"ArrowDown",
	"PageUp",
	"PageDown",
	"Home",
	"End",
	" ",
] as const;
export type PageScrollKey = (typeof PAGE_SCROLL_KEYS)[number];

/** Between the app and the page's own scripts, which may send anything. */
export const FLEET_PAGE_STORAGE_CHANNEL = "fleet-page-storage";

interface PageStorageValue {
	key: string;
	value: unknown;
	updatedAt: string | number;
}

export type FleetPageStorageReply =
	| {
			id: number;
			ok: true;
			writable: boolean;
			values?: PageStorageValue[];
			entry?: PageStorageValue;
	  }
	| {
			id: number;
			ok: false;
			error: { code: FleetPageStorageCode; message: string };
	  }
	| { type: "changed"; values: PageStorageValue[] };
