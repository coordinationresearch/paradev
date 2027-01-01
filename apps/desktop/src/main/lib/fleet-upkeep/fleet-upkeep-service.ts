import { execFile } from "node:child_process";
import { EventEmitter } from "node:events";
import { type FSWatcher, watch } from "node:fs";
import { join } from "node:path";
import { app } from "electron";
import { fleetPages } from "main/lib/fleet-pages";
import {
	isPrivateRequest,
	type PageClaim,
	type PageRequest,
	type PrivatePageRequest,
	versionOf,
} from "shared/types/fleet-pages";
import { IS_TEST_COPY } from "../named-install/this-install";
import { getFocusedOrLastWindow } from "../window-registry/window-registry";
import {
	buildShown,
	dropOffer,
	dueRequests,
	FLEET_PARADEV_DIR,
	mayClaim,
	numberedSince,
	type OpenedPage,
	openedBy,
	type PageOffer,
	PENDING_FOR_S,
	type PrivateShown,
	readOpened,
	readRanks,
	readRequests,
	readRules,
	readTypes,
	readWrote,
	requestsToOffer,
	targetOf,
	type WorkspaceRank,
	type WorkspaceType,
	type WorkspaceWrote,
	writeShown,
} from "./fleet-upkeep";
import {
	newestRequests,
	PRIVATE_REQUESTS,
	readPrivateRequests,
} from "./private-requests";

const POLL_MS = 5_000;
/** A refused private request is checked again after this, then twice as long each time. */
const REFUSED_S = 30;
const REFUSED_MAX_S = 900;
/** A page that loads is looked for at each scan, then less often as it takes longer. */
const LOADED_MAX_S = 60;
/** What a window takes at most to open the pane it claimed a page for. */
const PANE_OPENS_S = 2;

export type OfferedPageRequest = PageRequest & { targetWebContentsId: number };

type Refusal = PrivateShown & { until: number; waitS: number };

export interface FleetUpkeepOptions {
	dir?: string;
	privatePages?: Pick<
		typeof fleetPages,
		"isEnabled" | "whyMissing" | "hasPane"
	>;
	onQuit?: (write: () => void) => void;
	startedAt?: () => Promise<string>;
	nowS?: () => number;
	/** Reads the rules and `types.json` alone: the installed app takes the pages and writes `shown.json`. */
	isTestCopy?: boolean;
}

/** This process's start time as `ps` prints it in UTC, which Fleet compares. */
function processStart(): Promise<string> {
	return new Promise((resolve) => {
		execFile(
			"ps",
			["-o", "lstart=", "-p", String(process.pid)],
			// Fleet: UTC and the C locale on both sides, so a time zone change doesnt end Fleets trust.
			{ encoding: "utf8", env: { ...process.env, TZ: "UTC", LC_ALL: "C" } },
			(error, out) => resolve(error ? "" : out.trim()),
		);
	});
}

/**
 * Fleet's files for the fork (decisions 6 and 7). Main is the only reader of
 * the request files and the only writer of `shown.json`. It offers each due
 * request to one window, remembering the offer in memory only; the window
 * claims it when it is about to apply it, and only then does main record it
 * as opened. A request held for a row that doesn't exist yet is offered
 * again after a quit or reload, and an older request loses to a newer one.
 */
export class FleetUpkeepFiles extends EventEmitter {
	private running = false;
	private hasQuit = false;
	private opened = new Map<string, OpenedPage>();
	private readonly showing = new Map<number, Map<string, boolean>>();
	private readonly subscribers = new Map<number, number>();
	private rulesText = "";
	private rules: unknown = null;
	private typesText = "[]";
	private types: WorkspaceType[] = [];
	private ranksText = "[]";
	private ranks: WorkspaceRank[] = [];
	private wroteText = "[]";
	private wrote: WorkspaceWrote[] = [];
	/** Null until `ps` answers; nothing is claimed or written before. */
	private started: string | null = null;
	private lastShown = "";
	private writeFailed = false;
	/** By workspace ID. */
	private readonly offers = new Map<string, PageOffer>();
	/** The opened entry a claim replaced, by workspace ID, for a release. */
	private readonly beforeClaim = new Map<
		string,
		{ at: number; previous: OpenedPage | undefined }
	>();
	/** Private requests this Mac couldn't open, by workspace ID. */
	private readonly refused = new Map<string, Refusal>();
	/** When to look next for each page that loads, by workspace ID. */
	private readonly nextLook = new Map<string, number>();
	private isPrivateOn = false;
	private readonly watchers: FSWatcher[] = [];
	private readonly dir: string;
	private readonly privatePages: NonNullable<
		FleetUpkeepOptions["privatePages"]
	>;
	private readonly onQuit: (write: () => void) => void;
	private readonly startedAt: () => Promise<string>;
	private readonly nowS: () => number;
	private readonly isTestCopy: boolean;

	constructor(options: FleetUpkeepOptions = {}) {
		super();
		this.dir = options.dir ?? FLEET_PARADEV_DIR;
		this.privatePages = options.privatePages ?? fleetPages;
		this.onQuit =
			options.onQuit ?? ((write) => void app.on("will-quit", write));
		this.startedAt = options.startedAt ?? processStart;
		this.nowS = options.nowS ?? (() => Date.now() / 1000);
		this.isTestCopy = options.isTestCopy ?? IS_TEST_COPY;
	}

	private start(): void {
		if (this.running) return;
		this.running = true;
		this.opened = readOpened(this.dir);
		for (const path of [
			this.dir,
			join(this.dir, "pages"),
			join(this.dir, PRIVATE_REQUESTS),
		]) {
			try {
				this.watchers.push(watch(path, () => this.scan()));
			} catch {
				// A folder Fleet hasn't made yet: the poll covers it.
			}
		}
		setInterval(() => this.scan(), POLL_MS).unref();
		this.onQuit(() => {
			this.write(false);
			this.hasQuit = true;
		});
		this.scan();
		void this.startedAt().then((started) => {
			this.started = started;
			this.write(true);
			this.scan();
		});
	}

	currentRules(): unknown {
		this.start();
		return this.rules;
	}

	currentTypes(): WorkspaceType[] {
		this.start();
		return this.types;
	}

	currentRanks(): WorkspaceRank[] {
		this.start();
		return this.ranks;
	}

	currentWrote(): WorkspaceWrote[] {
		this.start();
		return this.wrote;
	}

	addSubscriber(webContentsId: number): void {
		this.start();
		this.subscribers.set(
			webContentsId,
			(this.subscribers.get(webContentsId) ?? 0) + 1,
		);
		this.scan();
	}

	removeSubscriber(webContentsId: number): void {
		const count = (this.subscribers.get(webContentsId) ?? 1) - 1;
		if (count > 0) {
			this.subscribers.set(webContentsId, count);
			return;
		}
		this.subscribers.delete(webContentsId);
		if (this.showing.delete(webContentsId)) this.write(true);
		for (const [workspaceId, offer] of this.offers) {
			if (offer.target === webContentsId) this.offers.delete(workspaceId);
		}
		this.scan();
	}

	/**
	 * A window is about to apply the request for `workspaceId` made at `at`.
	 * True when it is still the newest unopened one: main records it as
	 * opened and writes `shown.json`. False tells the window to drop it. A
	 * private one must also be this workspace's page, at a version that is here,
	 * unless its title says that it's still on its way.
	 */
	async claim(claim: PageClaim): Promise<boolean> {
		this.start();
		let request = this.claimable(claim);
		if (request && isPrivateRequest(request) && request.title === undefined) {
			const code = await this.privatePages.whyMissing(request);
			// The check can take a while: a newer request may have come meanwhile.
			request = this.claimable(claim);
			if (request && isPrivateRequest(request) && code !== null) {
				this.refuse(request, code);
				return false;
			}
		}
		if (!request) {
			// The window drops it; if it is still due (a file read failed, or
			// main wasn't ready), the next scan offers it again.
			dropOffer(this.offers, claim);
			return false;
		}
		const { workspaceId, at } = request;
		this.refused.delete(workspaceId);
		this.beforeClaim.set(workspaceId, {
			at,
			previous: this.opened.get(workspaceId),
		});
		this.opened.set(workspaceId, openedBy(request));
		this.nextLook.delete(workspaceId);
		this.write(true);
		return true;
	}

	/** Looks for each opened page whose files weren't here yet. */
	private lookForLoaded(now: number): void {
		for (const [workspaceId, last] of this.opened) {
			const { opened: at, private: page } = last;
			if (!page?.isLoading || now - at > PENDING_FOR_S) continue;
			const next = this.nextLook.get(workspaceId);
			if (next === undefined) {
				this.nextLook.set(workspaceId, now + PANE_OPENS_S);
				continue;
			}
			if (now < next) continue;
			this.nextLook.set(workspaceId, Number.POSITIVE_INFINITY);
			void this.privatePages
				.hasPane({ workspaceId, page: page.page, ...versionOf(page) })
				.catch(() => false)
				.then((isLoaded) => {
					const { opened, private: current } =
						this.opened.get(workspaceId) ?? {};
					if (opened !== at || !current) return;
					const waitS = Math.min((now - at) / 20, LOADED_MAX_S);
					this.nextLook.set(workspaceId, now + waitS);
					if (!isLoaded) return;
					const { isLoading: _, ...named } = current;
					this.opened.set(workspaceId, { ...last, private: named });
					this.write(true);
				});
		}
	}

	private claimable(claim: PageClaim): PageRequest | null {
		if (this.started === null) return null;
		const requests = this.requests();
		if (!mayClaim(requests, this.opened, claim, this.nowS())) return null;
		return requests.find((r) => r.workspaceId === claim.workspaceId) ?? null;
	}

	private refuse(request: PrivatePageRequest, code: string): void {
		const { workspaceId, page, at } = request;
		dropOffer(this.offers, request);
		const last = this.refused.get(workspaceId);
		const waitS =
			last?.at === at ? Math.min(last.waitS * 2, REFUSED_MAX_S) : REFUSED_S;
		this.refused.set(workspaceId, {
			page,
			...versionOf(request),
			at,
			state: "refused",
			code,
			waitS,
			until: this.nowS() + waitS,
		});
		this.write(true);
	}

	/** Each workspace's newest request. Off, no private file is read at all. */
	private requests(): PageRequest[] {
		if (this.isTestCopy) return [];
		const cloud = readRequests(this.dir);
		return this.privatePages.isEnabled()
			? newestRequests(cloud, readPrivateRequests(this.dir, this.nowS()))
			: cloud;
	}

	/** The window couldn't apply a request it claimed: it isn't opened after all. */
	release({ workspaceId, at }: { workspaceId: string; at: number }): void {
		dropOffer(this.offers, { workspaceId, at });
		const before = this.beforeClaim.get(workspaceId);
		if (!before || before.at !== at) return;
		this.beforeClaim.delete(workspaceId);
		if (this.opened.get(workspaceId)?.opened !== at) return;
		if (before.previous) this.opened.set(workspaceId, before.previous);
		else this.opened.delete(workspaceId);
		this.write(true);
	}

	/** A window's `showing` for each workspace row it has. */
	report(webContentsId: number, showing: Record<string, boolean>): void {
		this.start();
		this.showing.set(webContentsId, new Map(Object.entries(showing)));
		this.write(true);
	}

	private pickTarget(): number | null {
		const focused = getFocusedOrLastWindow();
		const focusedId =
			focused && !focused.isDestroyed() ? focused.webContents.id : null;
		if (focusedId !== null && this.subscribers.has(focusedId)) return focusedId;
		return this.subscribers.keys().next().value ?? null;
	}

	private scan(): void {
		const rules = readRules(this.dir);
		const text = JSON.stringify(rules);
		if (text !== this.rulesText) {
			this.rulesText = text;
			this.rules = rules;
			this.emit("rules", rules);
		}
		const types = readTypes(this.dir);
		const typesText = JSON.stringify(types);
		if (typesText !== this.typesText) {
			this.typesText = typesText;
			this.types = types;
			this.emit("types", types);
		}
		const ranks = readRanks(this.dir);
		const ranksText = JSON.stringify(ranks);
		if (ranksText !== this.ranksText) {
			this.ranksText = ranksText;
			this.ranks = ranks;
			this.emit("ranks", ranks);
		}
		const wrote = readWrote(this.dir);
		const wroteText = JSON.stringify(wrote);
		if (wroteText !== this.wroteText) {
			this.wroteText = wroteText;
			this.wrote = wrote;
			this.emit("wrote", wrote);
		}
		if (this.started === null) return;
		const requests = this.requests();
		let hasChanged = this.privatePages.isEnabled() !== this.isPrivateOn;
		for (const [id, refusal] of this.refused) {
			const isAsked = requests.some(
				(r) =>
					r.workspaceId === id &&
					r.at === refusal.at &&
					targetOf(r) === targetOf(refusal),
			);
			if (isAsked) continue;
			this.refused.delete(id);
			hasChanged = true;
		}
		// Fleet waits until `shown.json` names what its request names.
		for (const request of requests) {
			const { workspaceId } = request;
			const last = numberedSince(request, this.opened.get(workspaceId));
			if (!last) continue;
			this.opened.set(workspaceId, last);
			hasChanged = true;
		}
		if (this.writeFailed || hasChanged) this.write(true);
		const now = this.nowS();
		if (this.isPrivateOn) this.lookForLoaded(now);
		const due = dueRequests(requests, this.opened, now).filter(
			({ workspaceId, at }) => {
				const refusal = this.refused.get(workspaceId);
				return refusal?.at !== at || now >= refusal.until;
			},
		);
		const offer = requestsToOffer(due, this.offers, (target) =>
			this.subscribers.has(target),
		);
		for (const request of offer) {
			const target = this.pickTarget();
			if (target === null) return;
			this.offers.set(request.workspaceId, { at: request.at, target });
			this.emit("page", { ...request, targetWebContentsId: target });
		}
	}

	private write(running: boolean): void {
		if (this.started === null || this.isTestCopy || this.hasQuit) return;
		this.isPrivateOn = this.privatePages.isEnabled();
		const refused = new Map(
			[...this.refused].map(([id, { until: _, waitS: __, ...entry }]) => [
				id,
				entry,
			]),
		);
		const showing = new Map<string, boolean>();
		for (const windowShowing of this.showing.values()) {
			for (const [id, shown] of windowShowing) {
				showing.set(id, (showing.get(id) ?? false) || shown);
			}
		}
		const shown = buildShown({
			running,
			nowS: this.nowS(),
			pid: process.pid,
			started: this.started,
			version: app.getVersion(),
			opened: this.opened,
			showing,
			...(this.isPrivateOn && { refused }),
		});
		const { at: _at, ...answer } = shown;
		const text = JSON.stringify(answer);
		if (running && text === this.lastShown && !this.writeFailed) return;
		try {
			writeShown(shown, this.dir);
			this.lastShown = text;
			this.writeFailed = false;
		} catch (error) {
			// The 5 s scan writes again, so a stale file isn't trusted for long.
			if (!this.writeFailed) {
				console.warn("[fleet-upkeep] could not write shown.json", error);
			}
			this.writeFailed = true;
		}
	}
}

export const fleetUpkeepFiles = new FleetUpkeepFiles();
