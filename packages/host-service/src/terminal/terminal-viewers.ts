/**
 * Fleet: whose size a shared terminal takes.
 *
 * Upstream sizes a PTY to the smallest box among every client on screen, so a
 * window left open on another Mac, or a half-open connection, narrows the
 * terminal someone is typing in. Here the size follows the app window a person
 * last used, and only that window's own panes share their smallest box.
 */

/** How long a pane whose link dropped keeps its place and its box. */
export const LOST_PANE_HOLD_MS = 60_000;

export interface PaneIdentity {
	/** The app window. */
	viewer: string;
	/** The pane in it, the same across reconnects. */
	pane: string;
	/** Counts up with each of the pane's connections. */
	dial: number;
	/** A script drives this window: a test copy of the app. */
	scripted?: boolean;
}

export interface PaneParams {
	identity: PaneIdentity;
	/** Null while the pane is hidden. */
	dims: { cols: number; rows: number } | null;
}

interface Client {
	/** Null for clients that don't say: the phone app, the CLI, older desktops. */
	identity: PaneIdentity | null;
	/** When a person last used its window, 0 for never. */
	usedAt: number;
}

export class TerminalViewers<Socket> {
	private readonly clients = new Map<Socket, Client>();
	private everUsed = false;
	/** Whether only test copies have had it, so it may be a test's own terminal. */
	private onlyScripted: boolean;

	/** `existing`: the terminal ran before this host started. */
	constructor({ existing = false }: { existing?: boolean } = {}) {
		this.onlyScripted = !existing;
	}

	/**
	 * Gives a pane's new connection the place of its old one, which `replaced`
	 * names. `superseded` means a later connection already has it.
	 */
	seat(
		socket: Socket,
		identity: PaneIdentity,
	): { superseded: true } | { superseded: false; replaced: Socket | null } {
		let usedAt = 0;
		let replaced: Socket | null = null;
		for (const [other, client] of this.clients) {
			if (client.identity?.viewer !== identity.viewer) continue;
			if (client.identity.pane !== identity.pane) continue;
			if (client.identity.dial > identity.dial) return { superseded: true };
			replaced = other;
			usedAt = client.usedAt;
		}
		if (!identity.scripted) this.onlyScripted = false;
		if (replaced !== null) this.clients.delete(replaced);
		this.clients.set(socket, { identity, usedAt });
		return { superseded: false, replaced };
	}

	isIdentified(socket: Socket): boolean {
		return Boolean(this.clients.get(socket)?.identity);
	}

	/** A person used this client's window at `at`. An older time changes nothing. */
	noteUse(socket: Socket, at: number): void {
		const client = this.clients.get(socket) ?? { identity: null, usedAt: 0 };
		if (client.identity?.scripted) return;
		client.usedAt = Math.max(client.usedAt, at);
		this.clients.set(socket, client);
		this.everUsed = true;
	}

	remove(socket: Socket): void {
		this.clients.delete(socket);
	}

	/**
	 * The clients whose smallest box is the PTY's size: the panes of the window
	 * last used. All of them until any window is used, but a scripted window only
	 * in a terminal no other window has had. Empty when only windows nobody used are left, so
	 * the size stays as it is.
	 */
	sizing(onScreen: Socket[]): Socket[] {
		let owner: string | Socket | null = null;
		let latest = 0;
		for (const socket of onScreen) {
			const usedAt = this.clients.get(socket)?.usedAt ?? 0;
			if (usedAt > latest) {
				latest = usedAt;
				owner = this.viewerOf(socket);
			}
		}
		if (owner === null) {
			if (this.everUsed) return [];
			const people = onScreen.filter(
				(socket) => !this.clients.get(socket)?.identity?.scripted,
			);
			return people.length > 0 || !this.onlyScripted ? people : onScreen;
		}
		return onScreen.filter((socket) => this.viewerOf(socket) === owner);
	}

	private viewerOf(socket: Socket): string | Socket {
		return this.clients.get(socket)?.identity?.viewer ?? socket;
	}
}

const MAX_ID_LENGTH = 64;

function parseCount(value: string | undefined): number | null {
	return value && /^\d{1,15}$/.test(value) ? Number(value) : null;
}

/** Reads who a pane is, and its size, from its dial URL. */
export function parsePaneParams(query: {
	viewer?: string;
	pane?: string;
	dial?: string;
	cols?: string;
	rows?: string;
	scripted?: string;
}): PaneParams | null {
	const { viewer, pane } = query;
	const dial = parseCount(query.dial);
	if (!viewer || viewer.length > MAX_ID_LENGTH) return null;
	if (!pane || pane.length > MAX_ID_LENGTH || dial === null) return null;
	const cols = parseCount(query.cols);
	const rows = parseCount(query.rows);
	return {
		identity: {
			viewer,
			pane,
			dial,
			...(query.scripted === "1" ? { scripted: true } : {}),
		},
		dims: cols === null || rows === null ? null : { cols, rows },
	};
}

const ESC = "\x1b";
// Device attributes, status and cursor, modes, kitty flags, window, focus, and
// the string replies (colors, settings, graphics).
const TERMINAL_REPLIES = new RegExp(
	`^(?:${ESC}\\[(?:[?>=][\\d;]*c|\\??[\\d;]*[nR]|\\?[\\d;]*\\$y|\\?\\d*u|[\\d;]+t|[IO])` +
		`|${ESC}[\\]P_][^\\x07${ESC}]*(?:\\x07|${ESC}\\\\))+$`,
);

/**
 * Whether input is only what a terminal answers by itself when a program asks
 * it something, or its focus report. Nobody typed that.
 */
export function isTerminalReply(data: string): boolean {
	return TERMINAL_REPLIES.test(data);
}
