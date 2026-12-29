// Fleet: which of this window's requests go straight to the other Mac.
import type { DirectRoute, DirectTable } from "shared/types/direct-macs";

export interface HostTarget {
	routingKey: string;
	/** After `/hosts/<key>`, without the query. */
	path: string;
	url: URL;
}

/** What a person waits on. `/events` stays on the relay: it is what "online" means. */
const DIRECT_HTTP = ["/trpc/", "/chat-v3/trpc/"];
const DIRECT_SOCKETS = ["/terminal/", "/chat-v3/"];
/** Chromium opens six connections per address and queues the rest. */
const MAX_IN_FLIGHT = 6;
const DISTRUST_MS = 5_000;
const ACCESS_MS = 15 * 60_000;
const ACCESS_RETRY_MS = 30_000;
/** Early enough for several tries before the grant runs out. */
const RENEW_MS = 10 * 60_000;
/** A relay that accepts and never answers must not keep a grant alive. */
const ASK_LIMIT_MS = 10_000;
const WANT_EVERY_MS = 10_000;

/** Origins that may say who can use a host: this build's relay, and the API's choice. */
const relayOrigins = new Set<string>();

export function trustRelay(relayUrl: string): void {
	relayOrigins.add(new URL(relayUrl).origin);
}

const httpOrigin = (url: URL): string => url.origin.replace(/^ws/, "http");

export function parseHostUrl(input: string): HostTarget | null {
	// Cheap first: this runs on every request the window makes.
	if (!input.includes("/hosts/")) return null;
	let url: URL;
	try {
		url = new URL(input);
	} catch {
		return null;
	}
	const match = url.pathname.match(/^\/hosts\/([^/]+)(\/.*)$/);
	if (!match?.[1] || !match[2] || match[2].startsWith("//")) return null;
	try {
		return { routingKey: decodeURIComponent(match[1]), path: match[2], url };
	} catch {
		return null;
	}
}

/** The user a token names. Only for the host's records: the relay checked it. */
export function tokenSubject(token: string): string | null {
	try {
		const payload = token.split(".")[1] ?? "";
		const { sub } = JSON.parse(
			atob(payload.replaceAll("-", "+").replaceAll("_", "/")),
		) as { sub?: unknown };
		return typeof sub === "string" && sub !== "" ? sub : null;
	} catch {
		return null;
	}
}

export interface MainLink {
	want(routingKey: string, userId: string): void;
	refuse(routingKey: string): void;
	suspect(routingKey: string): void;
}

export interface LiveRoute {
	routingKey: string;
	port: number;
	capability: string;
}

interface Access {
	userId: string;
	relayOrigin: string;
	allowedUntil: number;
	nextCheckAt: number;
	lastWantAt: number;
}

export class DirectRoutes {
	private enabled = false;
	private hostIds = new Set<string>();
	private routes = new Map<string, DirectRoute>();
	private readonly distrustedUntil = new Map<string, number>();
	private readonly inFlight = new Map<string, number>();
	private readonly access = new Map<string, Access>();
	private readonly listeners = new Set<() => void>();

	constructor(
		private readonly deps: {
			main: MainLink;
			/** The window's real `fetch`: the access check always asks the relay. */
			fetch: typeof fetch;
			now(): number;
			/** Aborts after this long. */
			deadline(ms: number): AbortSignal;
		},
	) {}

	update(table: DirectTable): void {
		this.enabled = table.enabled;
		this.hostIds = new Set(table.hostIds);
		this.routes = new Map(table.routes.map((r) => [r.routingKey, r]));
		for (const listener of [...this.listeners]) listener();
	}

	onUpdate(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	all(): DirectRoute[] {
		return [...this.routes.values()];
	}

	/**
	 * Asks the relay again about Macs in use. A quiet open terminal makes no new
	 * request, so without this it would outlive the user's access.
	 */
	async recheck(freshToken: () => Promise<string | null>): Promise<void> {
		const now = this.deps.now();
		const due = [...this.access].filter(
			([routingKey, access]) =>
				this.routes.get(routingKey)?.state === "up" &&
				now >= access.nextCheckAt,
		);
		await Promise.all(
			due.map(([routingKey, access]) => {
				access.nextCheckAt = now + ACCESS_RETRY_MS;
				// Not a `want`: renewing alone would keep an unused link open.
				return this.checkAccess(routingKey, access, freshToken);
			}),
		);
	}

	forHttp(target: HostTarget, token: string | null): LiveRoute | null {
		if (!DIRECT_HTTP.some((root) => target.path.startsWith(root))) return null;
		if ((this.inFlight.get(target.routingKey) ?? 0) >= MAX_IN_FLIGHT) {
			return null;
		}
		return this.live(target, token);
	}

	forSocket(target: HostTarget, token: string | null): LiveRoute | null {
		if (!DIRECT_SOCKETS.some((root) => target.path.startsWith(root))) {
			return null;
		}
		return this.live(target, token);
	}

	began(routingKey: string): () => void {
		this.inFlight.set(routingKey, (this.inFlight.get(routingKey) ?? 0) + 1);
		let held = true;
		return () => {
			if (!held) return;
			held = false;
			this.inFlight.set(routingKey, (this.inFlight.get(routingKey) ?? 1) - 1);
		};
	}

	/** Whether this window would go direct now. Asks nobody and changes nothing. */
	usable(routingKey: string): boolean {
		return this.ready(routingKey) !== null;
	}

	/** Something failed on the way: use the relay while main finds out why. */
	distrust(routingKey: string): void {
		this.distrustedUntil.set(routingKey, this.deps.now() + DISTRUST_MS);
		this.deps.main.suspect(routingKey);
	}

	private live(target: HostTarget, token: string | null): LiveRoute | null {
		const { routingKey } = target;
		if (!this.enabled || !token) return null;
		if (!relayOrigins.has(httpOrigin(target.url))) return null;
		if (!this.isListed(routingKey)) return null;
		if (!this.hasAccess(target, token)) return null;
		return this.ready(routingKey);
	}

	private isListed(routingKey: string): boolean {
		return this.hostIds.has(routingKey.slice(routingKey.indexOf(":") + 1));
	}

	private ready(routingKey: string): LiveRoute | null {
		const now = this.deps.now();
		if (!this.enabled || !this.isListed(routingKey)) return null;
		if (now >= (this.access.get(routingKey)?.allowedUntil ?? 0)) return null;
		if (now < (this.distrustedUntil.get(routingKey) ?? 0)) return null;
		const route = this.routes.get(routingKey);
		if (route?.state !== "up" || !route.port || !route.capability) return null;
		return { routingKey, port: route.port, capability: route.capability };
	}

	/** The relay decides who may use a host, so ask it first and keep asking. */
	private hasAccess({ routingKey, url }: HostTarget, token: string): boolean {
		const userId = tokenSubject(token);
		if (!userId) return false;
		const now = this.deps.now();
		let access = this.access.get(routingKey);
		if (access?.userId !== userId) {
			access = {
				userId,
				relayOrigin: httpOrigin(url),
				allowedUntil: 0,
				nextCheckAt: 0,
				lastWantAt: 0,
			};
			this.access.set(routingKey, access);
		}
		if (now >= access.nextCheckAt) {
			access.nextCheckAt = now + ACCESS_RETRY_MS;
			void this.checkAccess(routingKey, access, token).then((granted) => {
				if (!granted) return;
				access.lastWantAt = this.deps.now();
				this.deps.main.want(routingKey, userId);
			});
		}
		if (now >= access.allowedUntil) return false;
		if (now - access.lastWantAt >= WANT_EVERY_MS) {
			access.lastWantAt = now;
			this.deps.main.want(routingKey, userId);
		}
		return true;
	}

	/** True when the relay just let this user in. */
	private async checkAccess(
		routingKey: string,
		access: Access,
		token: string | (() => Promise<string | null>),
	): Promise<boolean> {
		// 0 is no answer: the last grant then runs out by itself.
		const status = await this.askRelay(routingKey, access, token).catch(
			() => 0,
		);
		if (this.access.get(routingKey) !== access) return false;
		const now = this.deps.now();
		if (status === 200) {
			access.allowedUntil = now + ACCESS_MS + ACCESS_RETRY_MS;
			access.nextCheckAt = now + RENEW_MS;
			return true;
		}
		if (
			status === 401 ||
			status === 403 ||
			(access.allowedUntil > 0 && now >= access.allowedUntil)
		) {
			access.allowedUntil = 0;
			this.deps.main.refuse(routingKey);
		}
		return false;
	}

	private askRelay(
		routingKey: string,
		access: Access,
		token: string | (() => Promise<string | null>),
	): Promise<number> {
		const signal = this.deps.deadline(ASK_LIMIT_MS);
		// Getting a token takes no signal, so the deadline races the whole job.
		const late = new Promise<never>((_, reject) => {
			signal.addEventListener("abort", () => reject(signal.reason), {
				once: true,
			});
		});
		const ask = async () => {
			const given = typeof token === "string" ? token : await token();
			if (!given || tokenSubject(given) !== access.userId) return 0;
			const response = await this.deps.fetch(
				`${access.relayOrigin}/hosts/${encodeURIComponent(routingKey)}/_whoowns`,
				{
					headers: { authorization: `Bearer ${given}` },
					cache: "no-store",
					signal,
				},
			);
			return response.status;
		};
		return Promise.race([ask(), late]);
	}
}
