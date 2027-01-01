import { type ChildProcess, execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type {
	FleetPageChange,
	FleetPageChoices,
	FleetPageCopy,
	FleetPageHistory,
	FleetPageLooked,
	FleetPageOpened,
	FleetPagePicture,
	FleetPageRead,
	FleetPageStorageAnswer,
	FleetPageSummary,
	FleetPagesAnswer,
	FleetPagesStatus,
	PageVersion,
} from "shared/types/fleet-pages";
import type { z } from "zod";
import {
	historyAnswer,
	listAnswer,
	type PageSettings,
	type PageTarget,
	pageAddress,
	pageSettings,
	readAnswer,
	readinessAnswer,
	readView,
	type ServiceAnswer,
	servedView,
	stateAnswer,
	stateSendAnswer,
	storageCode,
} from "./contract";
import { GLASS_SCRIPT } from "./glass-script";
import { pagePictures } from "./page-pictures";
import { PINCH_SCRIPT } from "./pinch-script";
import { SentChoices } from "./sent-choices";
import { ServeChild, type ServeOp } from "./serve-child";
import { ServeKeeper } from "./serve-keeper";
import { OpenTimer, shownLine } from "./timing";

const SETTINGS_PATH = join(
	homedir(),
	".config/fleet/paradev/private-pages.json",
);
const COMMAND = join(
	homedir(),
	".local/share/fleet-pages-service/fleetpages-service",
);
const MAX_OUTPUT = 8 * 1024 * 1024;
const MAX_RECEIPT = 64 * 1024;
const MAX_VIEWS = 24;
const MAX_POSITIONS = 100;
/** Pages whose pictures stay in memory, about 200 KB each. */
const MAX_PICTURED = 40;
const STATUS_MS = 10_000;
/** A pane that waits for a page looks more often, also in a window long hidden. */
const AWAITED_MS = 90_000;
/** How long a service that stopped answering keeps the last status. */
const KEEP_STATUS_MS = 60_000;
/** The reader ends with the app; this ends one the app lost track of. */
const SERVE_S = 12 * 60 * 60;
const SCROLL_MS = 2_000;
/** The longest a new page waits for where the one before it is scrolled to. */
const PLACE_MS = 300;
/** A busy Mac's page takes a while to answer. */
const FRAME_MS = 5_000;
/** Farther than any page scrolls. A page's own scripts can answer anything. */
const MAX_SCROLL = 10_000_000;

export interface PageFrame {
	url: string;
	executeJavaScript(code: string): Promise<unknown>;
}

/** The window a view belongs to. */
export interface PageOwner {
	id: number;
	/** The app's own document, which is what frames the page. */
	url: string;
	frames(): PageFrame[];
}

export interface FleetPagesOptions {
	settingsPath?: string;
	command?: string;
	env?: Record<string, string>;
	timeoutMs?: number;
	syncTimeoutMs?: number;
	restartMs?: number;
	frameMs?: number;
	/** Where what the user sent is kept; without it, only until the app ends. */
	sentPath?: string;
	now?: () => number;
	log?: (line: string) => void;
	/** A picture as a small data URL, or null for one it can't read. */
	shrink?: (bytes: Buffer, type: string) => string | null;
}

interface PageRef {
	workspaceId: string;
	page: string;
}

interface OpenInput extends PageRef {
	paneId: string;
	revision?: number;
	publish?: string;
	/** The revision or publish whose scroll place it takes, with none of its own. */
	placeOf?: number | string;
}

type VersionInput = PageRef & Pick<OpenInput, "revision" | "publish">;

/** The process that serves a page: `serve` for all of them, or one of its own. */
type Reader = ServeChild | ChildProcess;

interface LiveView {
	key: string;
	owner: PageOwner;
	reader: Reader;
	close: () => void;
	page: string;
	/** `serve`'s name for a view whose page can save values. */
	stateId: string | null;
	url: string;
	position: string;
	placeOf: string | null;
	loaded: boolean;
	/** A look at where it's scrolled to that hasn't been answered. */
	placing: Promise<void> | null;
}

interface Found {
	ok: true;
	history: FleetPageHistory;
	ageS: number | null;
	view: NonNullable<ReturnType<typeof readView>>;
	reader: Reader;
	close: () => void;
	stateId?: string;
}

interface Refused {
	ok: false;
	code: string;
}

/** One question, as a command of its own and as `serve` takes it. */
interface Question {
	args: string[];
	op: ServeOp;
	fields?: Record<string, unknown>;
}

/** The service isn't set up here, or is switched off. */
const OFF_CODES = new Set(["no-service", "disabled"]);

const failed = (code: string): Refused => ({ ok: false, code });
const bindingOf = (workspaceId: string) => `paradev:${workspaceId}`;

/** The only sources a page may be framed by: this app's file or dev server. */
export function frameAncestor(url: string): string | null {
	if (!URL.canParse(url)) return null;
	const { protocol, hostname, origin } = new URL(url);
	if (protocol === "file:") return "file:";
	return protocol === "http:" && hostname === "localhost" ? origin : null;
}

function serviceEnv(extra: Record<string, string>): Record<string, string> {
	const { HOME, SSH_AUTH_SOCK } = process.env;
	return {
		HOME: HOME ?? homedir(),
		TMPDIR: tmpdir(),
		PATH: "/usr/bin:/bin:/usr/sbin:/sbin",
		LANG: "en_US.UTF-8",
		...(SSH_AUTH_SOCK && { SSH_AUTH_SOCK }),
		...extra,
	};
}

const whyOff = ({ noAnswer }: { noAnswer?: true }) =>
	noAnswer ? "no-answer" : "disabled";

const toSummary = (
	row: z.infer<typeof listAnswer>["pages"][number],
): FleetPageSummary => ({
	page: row.page,
	title: row.title,
	latest: row.latest,
	updatedAt: row.updated_at,
});

/**
 * The private pages on this Mac. It asks Fleet's page service through one
 * process that stays up. A service without `serve` runs once for each read, and
 * once for each page on screen. Off until the settings file and the service
 * both say on.
 */
export class FleetPages {
	private readonly settingsPath: string;
	private readonly command: string;
	private readonly env: Record<string, string>;
	private readonly timeoutMs: number;
	private readonly syncTimeoutMs: number;
	private readonly frameMs: number;
	private readonly sent: SentChoices;
	private readonly now: () => number;
	private readonly log: (line: string) => void;
	private readonly shrink: NonNullable<FleetPagesOptions["shrink"]>;
	private readonly pictured = new Map<string, FleetPagePicture[]>();
	private readonly server: ServeKeeper;
	private readonly running = new Map<string, Promise<ServiceAnswer>>();
	private readonly views = new Map<string, LiveView>();
	private readonly turns = new Map<string, number>();
	private readonly positions = new Map<string, [number, number]>();
	private starting = new Set<ChildProcess>();
	private turn = 0;
	/** The pane of each open on its way, by turn. */
	private readonly opening = new Map<number, { key: string; page: string }>();
	private lastStatus: {
		at: number;
		instance: string;
		value: Extract<FleetPagesStatus, { on: true }>;
		copy: (Omit<FleetPageCopy, "isCopying"> & { pages: string[] }) | null;
	} | null = null;
	/** When a pane last looked for each publish that isn't here, in ms. */
	private readonly awaited = new Map<string, number>();
	private scrollTimer: ReturnType<typeof setInterval> | null = null;

	constructor(options: FleetPagesOptions = {}) {
		this.settingsPath = options.settingsPath ?? SETTINGS_PATH;
		this.command = options.command ?? COMMAND;
		this.env = serviceEnv(options.env ?? {});
		this.timeoutMs = options.timeoutMs ?? 10_000;
		this.syncTimeoutMs = options.syncTimeoutMs ?? 60_000;
		this.frameMs = options.frameMs ?? FRAME_MS;
		this.sent = new SentChoices(options.sentPath ?? null);
		this.now = options.now ?? Date.now;
		this.log = options.log ?? (() => {});
		this.shrink = options.shrink ?? (() => null);
		this.server = new ServeKeeper({
			command: this.command,
			env: this.env,
			startMs: this.timeoutMs,
			restartMs: options.restartMs ?? 1_000,
			now: this.now,
		});
	}

	/** Has the service up before the first page asks for it. */
	start(): void {
		const settings = this.settings();
		if (settings) void this.server.current(settings.instance);
	}

	/** The settings file says on; the service may still say off. */
	isEnabled(): boolean {
		return this.settings() !== null;
	}

	async status(): Promise<FleetPagesStatus> {
		const settings = this.settings();
		if (!settings) return this.turnedOff();
		const last =
			this.lastStatus?.instance === settings.instance ? this.lastStatus : null;
		if (last && this.now() - last.at < STATUS_MS) return last.value;
		const answer = await this.run({ args: ["readiness"], op: "status" });
		if (!this.settings()) return this.turnedOff();
		const status = answer.ok ? this.note(answer.body) : null;
		if (status) return status;
		if (!answer.ok && OFF_CODES.has(answer.code)) return this.turnedOff();
		const isRecent = last && this.now() - last.at < KEEP_STATUS_MS;
		return isRecent ? last.value : { ...this.turnedOff(), noAnswer: true };
	}

	async list(
		workspaceId: string,
	): Promise<FleetPagesAnswer<FleetPageSummary[]>> {
		const status = await this.status();
		if (!status.on) return failed(whyOff(status));
		const binding = bindingOf(workspaceId);
		const answer = await this.run({
			args: ["list", "--binding", binding],
			op: "list",
			fields: { binding },
		});
		if (!answer.ok) return answer;
		const read = listAnswer.safeParse(answer.body);
		if (!read.success) return failed("internal");
		const pages = read.data.pages
			.filter((row) => row.binding === binding)
			.map(toSummary);
		return { ok: true, value: pages };
	}

	/** `awaits`: the publish a pane waits for. */
	async read({
		viewId,
		awaits,
		...ref
	}: PageRef & {
		viewId?: string;
		awaits?: string;
	}): Promise<FleetPageLooked> {
		if (awaits) this.noteAwaited(awaits);
		const read = await this.look(ref);
		const view = this.views.get(viewId ?? "");
		// One opened by the per-call commands has its buttons off.
		const isOutdated =
			view !== undefined && !isServed(view.reader) && this.server.isReady;
		const serving = view !== undefined && !hasEnded(view.reader) && !isOutdated;
		const copy = this.lastStatus?.copy;
		if (!copy) return { ...read, serving };
		const { pages, ...rest } = copy;
		const isCopying = pages.includes(ref.page);
		return { ...read, serving, copy: { ...rest, isCopying } };
	}

	/**
	 * Whether a pane has loaded this version. With no pane opening it or waiting
	 * for it, as in a workspace that isn't open, whether one could.
	 */
	async hasPane({
		revision,
		publish,
		...ref
	}: PageRef & PageVersion): Promise<boolean> {
		const history = await this.history(ref);
		if (!history.ok) return false;
		const wanted =
			publish ??
			history.value.revisions.find((r) => r.revision === revision)?.publish;
		if (!wanted || !hasPublish(history.value, wanted)) return false;
		const inPane = this.isInPane(ref.page, wanted);
		if (inPane !== null) return inPane;
		const instance = this.settings()?.instance;
		const child = instance ? await this.server.current(instance) : null;
		if (!child) return true;
		const found = await this.findServed(
			child,
			{ ...ref, publish: wanted },
			{ ancestor: "file:" },
			() => false,
		);
		if (!found?.ok) return false;
		found.close();
		// One may have started to open it meanwhile.
		return this.isInPane(ref.page, wanted) ?? true;
	}

	/** Whether a pane has loaded it; null when no pane is after it. */
	private isInPane(page: string, publish: string): boolean | null {
		const views = [...this.views.values()].filter(
			(view) =>
				view.position === `${page}/${publish}` && !hasEnded(view.reader),
		);
		if (views.length > 0) return views.some((view) => view.loaded);
		const isOpening = [...this.opening.values()].some((o) => o.page === page);
		return isOpening || this.isAwaited(publish) ? false : null;
	}

	private noteAwaited(publish: string): void {
		for (const known of this.awaited.keys()) {
			if (!this.isAwaited(known)) this.awaited.delete(known);
		}
		this.awaited.set(publish, this.now());
	}

	private isAwaited(publish: string): boolean {
		const at = this.awaited.get(publish);
		return at !== undefined && this.now() - at < AWAITED_MS;
	}

	private async look(ref: PageRef): Promise<FleetPagesAnswer<FleetPageRead>> {
		const status = await this.status();
		if (!status.on) return failed(whyOff(status));
		const history = await this.history(ref);
		if (!history.ok) return history;
		return {
			ok: true,
			value: {
				history: history.value,
				ageS: (this.lastStatus?.value ?? status).ageS,
				isFast: this.server.isReady,
			},
		};
	}

	/**
	 * Null when this workspace's page has this version on this Mac, after one
	 * pull for a number that isn't here yet; else why not. No pull brings a
	 * publish, which only the Mac that made it has.
	 */
	async whyMissing({
		revision,
		publish,
		...ref
	}: PageRef & PageVersion): Promise<string | null> {
		const status = await this.status();
		if (!status.on) return whyOff(status);
		const look = async () => {
			const history = await this.history(ref);
			if (!history.ok) return history.code;
			const isHere =
				publish === undefined
					? history.value.revisions.some((r) => r.revision === revision)
					: hasPublish(history.value, publish);
			return isHere ? null : "not-found";
		};
		const code = await look();
		if (code !== "not-found" || publish !== undefined) return code;
		await this.sync();
		return look();
	}

	/**
	 * The newest request for a pane wins; an older one answers `superseded`. The
	 * pane's page before it stays served until the pane drops it.
	 */
	async open(
		owner: PageOwner,
		input: OpenInput,
	): Promise<FleetPagesAnswer<FleetPageOpened>> {
		const key = `${owner.id}:${input.paneId}`;
		const turn = ++this.turn;
		this.turns.set(key, turn);
		const isStale = () => this.turns.get(key) !== turn;

		const ancestor = frameAncestor(owner.url);
		if (!ancestor) return failed("bad-request");
		const others = new Set([...this.opening.values()].map((o) => o.key));
		for (const live of this.views.values()) others.add(live.key);
		others.delete(key);
		if (others.size >= MAX_VIEWS) return failed("busy");
		const timer = new OpenTimer();
		this.opening.set(turn, { key, page: input.page });
		const found = await this.find(input, ancestor, isStale, timer).finally(() =>
			this.opening.delete(turn),
		);
		this.log(timer.line(found.ok));
		if (!found.ok) {
			const isComing = found.code === "not-found" && !isStale();
			if (isComing && input.publish) this.noteAwaited(input.publish);
			return found;
		}
		const { history, ageS, view, reader, close, stateId } = found;
		if (isStale() || !this.settings()) {
			close();
			return failed("superseded");
		}
		if (hasEnded(reader)) return failed("internal");
		const id = randomUUID();
		const savesAs = view.scripts ? (stateId ?? null) : null;
		const { placeOf } = input;
		const before =
			typeof placeOf === "number"
				? history.revisions.find((r) => r.revision === placeOf)?.publish
				: placeOf;
		this.views.set(id, {
			key,
			owner,
			reader,
			close,
			page: input.page,
			stateId: savesAs,
			url: view.url,
			position: `${input.page}/${view.publish}`,
			placeOf: before ? `${input.page}/${before}` : null,
			loaded: false,
			placing: null,
		});
		this.scrollTimer ??= setInterval(() => void this.keepScroll(), SCROLL_MS);
		this.scrollTimer.unref?.();
		return {
			ok: true,
			value: {
				history,
				ageS,
				isFast: this.server.isReady,
				view: {
					...view,
					id,
					title: titleOf(history, view),
					scripts: savesAs !== null,
				},
			},
		};
	}

	/** What the page on screen has saved. */
	async choices(
		ownerId: number,
		viewId: string,
	): Promise<FleetPageStorageAnswer<FleetPageChoices>> {
		const asked = await this.askState(ownerId, viewId, "state");
		if (!asked.ok) return asked;
		const read = stateAnswer.safeParse(asked.value.body);
		if (!read.success) return { ok: false, code: "unavailable" };
		const { writable, waiting, unsent } = read.data;
		const values = read.data.values.flatMap(({ key, value, at }) =>
			value === undefined
				? []
				: [{ key, json: JSON.stringify(value), updatedAt: at }],
		);
		const changes = this.sent.changes(asked.value.page, values);
		return { ok: true, value: { writable, waiting, unsent, values, changes } };
	}

	/** `json` null removes the value. `change` is safe to repeat. */
	async saveChoice(
		ownerId: number,
		{
			viewId,
			change,
			key,
			json,
		}: FleetPageChange & { viewId: string; change: string },
	): Promise<FleetPageStorageAnswer<null>> {
		const asked = await this.askState(ownerId, viewId, "state-set", {
			change,
			key,
			...(json === null ? { remove: true } : { value: JSON.parse(json) }),
		});
		return asked.ok ? { ok: true, value: null } : asked;
	}

	/** Hands the user's session the list the user saw. `send` is safe to repeat. */
	async sendChoices(
		ownerId: number,
		{
			viewId,
			send,
			changes,
		}: { viewId: string; send: string; changes: FleetPageChange[] },
	): Promise<FleetPageStorageAnswer<{ delivered: boolean }>> {
		const values = Object.fromEntries(
			changes.map(({ key, json }) => [
				key,
				json === null ? null : JSON.parse(json),
			]),
		);
		const asked = await this.askState(ownerId, viewId, "state-send", {
			send,
			values,
		});
		if (!asked.ok) return asked;
		const read = stateSendAnswer.safeParse(asked.value.body);
		const delivered = read.data?.delivered === true;
		if (!delivered && !read.data?.saved) {
			return { ok: false, code: "unavailable" };
		}
		this.sent.note(asked.value.page, changes);
		return { ok: true, value: { delivered } };
	}

	private async askState(
		ownerId: number,
		viewId: string,
		op: ServeOp,
		fields: Record<string, unknown> = {},
	): Promise<FleetPageStorageAnswer<{ page: string; body: unknown }>> {
		const view = this.views.get(viewId);
		const isOwn = view?.owner.id === ownerId;
		if (!isOwn || !view.stateId || !isServed(view.reader)) {
			return { ok: false, code: "unavailable" };
		}
		const answer = await view.reader.ask(
			op,
			{ ...fields, view_id: view.stateId },
			this.timeoutMs,
		);
		if (!answer) return { ok: false, code: "unavailable" };
		return answer.ok
			? { ok: true, value: { page: view.page, body: answer.body } }
			: { ok: false, code: storageCode(answer.code) };
	}

	/** The newest version's before and after, or its first picture. */
	async pictures(ref: PageRef): Promise<FleetPagesAnswer<FleetPagePicture[]>> {
		const instance = this.settings()?.instance;
		const child = instance ? await this.server.current(instance) : null;
		if (!child) return failed("no-answer");
		const found = await this.findServed(
			child,
			ref,
			{ ancestor: "file:" },
			() => false,
		);
		if (!found) return failed("internal");
		if (!found.ok) return found;
		const { view, close } = found;
		const key = `${ref.page}/${view.revision ?? view.publish}`;
		try {
			const pictures =
				this.pictured.get(key) ??
				(await pagePictures(view.url, this.shrink, this.timeoutMs));
			this.pictured.delete(key);
			this.pictured.set(key, pictures);
			for (const oldest of this.pictured.keys()) {
				if (this.pictured.size <= MAX_PICTURED) break;
				this.pictured.delete(oldest);
			}
			return { ok: true, value: pictures };
		} catch {
			return failed("internal");
		} finally {
			close();
		}
	}

	/** Pulls what this Mac is missing. */
	async sync(): Promise<FleetPagesAnswer<null>> {
		if (!(await this.status()).on) return failed("disabled");
		const answer = await this.run(
			{ args: ["sync"], op: "sync" },
			this.syncTimeoutMs,
		);
		this.lastStatus = null;
		return answer.ok ? { ok: true, value: null } : answer;
	}

	/** Ends one page of a pane, which has another on screen. */
	drop(ownerId: number, viewId: string): void {
		if (this.views.get(viewId)?.owner.id === ownerId) this.stop(viewId);
	}

	/** Drops a pane's pages, and any open still on its way to it. */
	release(ownerId: number, paneId: string): void {
		const key = `${ownerId}:${paneId}`;
		this.turns.delete(key);
		for (const [id, view] of this.views) if (view.key === key) this.stop(id);
	}

	releaseOwner(ownerId: number): void {
		for (const key of this.turns.keys()) {
			if (key.startsWith(`${ownerId}:`)) this.turns.delete(key);
		}
		for (const [id, view] of this.views) {
			if (view.owner.id === ownerId) this.stop(id);
		}
	}

	stopAll(): void {
		this.stopViews();
		this.server.stop();
	}

	/** Notes how long a page took to show after the user clicked its tab. */
	shown(timing: { ms: number; isAhead: boolean }): void {
		this.log(shownLine(timing));
	}

	/**
	 * Puts a page that finished loading where it was last read, ready to pinch.
	 * False when the page isn't there: a failed load ends in an error page.
	 */
	async loaded(ownerId: number, viewId: string): Promise<boolean> {
		const view = this.views.get(viewId);
		if (view?.owner.id !== ownerId) return false;
		view.placing = null;
		const run = (code: string) =>
			within(this.frameMs, this.frameOf(view)?.executeJavaScript(code));
		if ((await run("location.protocol")) !== "http:") return false;
		const isFirst = !view.loaded;
		if (isFirst) {
			const before = [...this.views.values()].find(
				(live) => live.key === view.key && live !== view && live.loaded,
			);
			if (before) await within(PLACE_MS, this.keepPlace(before));
		}
		const [x, y] = (isFirst && this.positions.get(view.placeOf ?? "")) ||
			this.positions.get(view.position) || [0, 0];
		if (x || y) {
			await run(`scrollTo({ left: ${x}, top: ${y}, behavior: "instant" })`);
		}
		await run(`${GLASS_SCRIPT}\n${PINCH_SCRIPT}`);
		view.loaded = true;
		return !hasEnded(view.reader) && this.views.has(viewId);
	}

	/** Remembers where each page on screen is scrolled to. */
	async keepScroll(): Promise<void> {
		await Promise.all([...this.views.values()].map((v) => this.keepPlace(v)));
	}

	/** A page stuck in a loop never answers, so it's asked once. */
	private keepPlace(view: LiveView): Promise<void> {
		if (!view.loaded) return Promise.resolve();
		view.placing ??= this.readPlace(view).then(() => {
			view.placing = null;
		});
		return view.placing;
	}

	private async readPlace(view: LiveView): Promise<void> {
		const at = await this.frameOf(view)
			?.executeJavaScript("[scrollX, scrollY]")
			.catch(() => null);
		if (!Array.isArray(at) || at.length !== 2) return;
		if (!at.every((n) => Number.isFinite(n) && Math.abs(n) <= MAX_SCROLL)) {
			return;
		}
		this.positions.delete(view.position);
		this.positions.set(view.position, [Number(at[0]), Number(at[1])]);
		for (const oldest of this.positions.keys()) {
			if (this.positions.size <= MAX_POSITIONS) break;
			this.positions.delete(oldest);
		}
	}

	/**
	 * Whether a frame may go to an address. `frames` holds the frame's own
	 * address, then its parents'. A page stays inside the version it was opened
	 * at, and no other frame opens one, except the view this window was given.
	 */
	allowsNavigation(
		ownerId: number,
		frames: readonly string[],
		target: string,
	): boolean {
		for (const url of frames) {
			const page = pageAddress(url);
			if (page) return target.startsWith(page.prefix);
		}
		if (!pageAddress(target)) return true;
		for (const view of this.views.values()) {
			if (view.owner.id !== ownerId || view.url !== target) continue;
			if (!hasEnded(view.reader)) return true;
		}
		return false;
	}

	private settings(): PageSettings | null {
		try {
			const json = JSON.parse(readFileSync(this.settingsPath, "utf8"));
			return pageSettings.safeParse(json).data ?? null;
		} catch {
			return null;
		}
	}

	private turnedOff(): { on: false } {
		this.lastStatus = null;
		this.pictured.clear();
		this.stopViews();
		if (!this.settings()) this.server.stop();
		return { on: false };
	}

	private stopViews(): void {
		this.turns.clear();
		for (const child of this.starting) child.kill();
		for (const id of [...this.views.keys()]) this.stop(id);
	}

	/** Keeps the service's state from an answer. Null when it has none. */
	private note(body: unknown): FleetPagesStatus | null {
		const settings = this.settings();
		const read = readinessAnswer.safeParse(body);
		if (!settings || !read.success) return null;
		const { service } = read.data;
		if (!service.enabled) return this.turnedOff();
		const value = {
			on: true as const,
			ageS:
				service.role === "authority"
					? 0
					: service.confirmed_at === null
						? null
						: service.age,
		};
		const confirmedAt = Date.parse(service.confirmed_at ?? "");
		this.lastStatus = {
			at: this.now(),
			instance: settings.instance,
			value,
			copy: service.copy
				? {
						...service.copy,
						confirmedAt: Number.isNaN(confirmedAt) ? null : confirmedAt,
					}
				: null,
		};
		return value;
	}

	/** When each of a page's versions went up. */
	async history(ref: PageRef): Promise<FleetPagesAnswer<FleetPageHistory>> {
		const { page, workspaceId } = ref;
		const answer = await this.run({
			args: ["history", page],
			op: "read",
			fields: { page, binding: bindingOf(workspaceId) },
		});
		return answer.ok ? historyIn(answer.body, ref) : answer;
	}

	/** One ask when `serve` is up, else three commands. */
	private async find(
		input: OpenInput,
		ancestor: string,
		isStale: () => boolean,
		timer: OpenTimer,
	): Promise<Found | Refused> {
		const instance = this.settings()?.instance;
		const child = instance ? await this.server.current(instance) : null;
		timer.lap("ready");
		if (child) {
			const found = await this.findServed(
				child,
				input,
				{ ancestor, scripts: 1 },
				isStale,
			);
			timer.lap("ask");
			if (found) return found;
			timer.fallBack();
		}
		const status = await this.status();
		timer.lap("status");
		if (!status.on) return failed(whyOff(status));
		const read = await this.history(input);
		timer.lap("history");
		if (isStale()) return failed("superseded");
		if (!read.ok) return read;
		const target = pickTarget(read.value, input);
		if (!target) return failed("not-found");
		const served = await this.serve(target, ancestor);
		timer.lap("start");
		if (!served.ok) return isStale() ? failed("superseded") : served;
		const { child: reader, view } = served;
		return {
			ok: true,
			history: read.value,
			ageS: status.ageS,
			view,
			reader,
			close: () => reader.kill(),
		};
	}

	/** Null when the process ended before it answered. */
	private async findServed(
		child: ServeChild,
		input: VersionInput,
		frame: { ancestor: string; scripts?: 1 },
		isStale: () => boolean,
	): Promise<Found | Refused | null> {
		const { page, workspaceId, revision, publish } = input;
		const answer = await child.ask(
			"open",
			{
				page,
				binding: bindingOf(workspaceId),
				...(publish !== undefined ? { publish } : { revision }),
				...frame,
			},
			this.timeoutMs,
		);
		if (!answer) return isStale() ? failed("superseded") : null;
		if (!answer.ok) {
			if (isStale()) return failed("superseded");
			if (!OFF_CODES.has(answer.code)) return answer;
			this.turnedOff();
			return failed("disabled");
		}
		const { body } = answer;
		const served = servedView.safeParse(body);
		if (!served.success) return failed("internal");
		const close = () => void child.ask("release", served.data, this.timeoutMs);
		const refuse = (code: string) => {
			close();
			return failed(code);
		};
		const isMoved = this.settings()?.instance !== child.instance;
		if (isStale() || isMoved) return refuse("superseded");
		const status = this.note(body);
		if (!status) return refuse("internal");
		if (!status.on) return refuse("disabled");
		const history = historyIn(body, input);
		if (!history.ok) return refuse(history.code);
		const target = pickTarget(history.value, input);
		if (!target) return refuse("not-found");
		const view = readView(body, target);
		if (!view) return refuse("mismatch");
		return {
			ok: true,
			history: history.value,
			ageS: status.ageS,
			view,
			reader: child,
			close,
			stateId: served.data.view_id,
		};
	}

	private run(
		question: Question,
		timeout = this.timeoutMs,
	): Promise<ServiceAnswer> {
		const instance = this.settings()?.instance;
		if (!instance) return Promise.resolve(failed("disabled"));
		const { args, op, fields = {} } = question;
		const line = ["--instance", instance, ...args];
		const key = line.join(" ");
		const already = this.running.get(key);
		if (already) return already;
		const answer = this.server
			.current(instance)
			.then((child) => child?.ask(op, fields, timeout))
			.then((served) => served ?? this.runCommand(line, timeout))
			// Turned off, or moved to another store, while the service answered.
			.then((read) => {
				if (this.settings()?.instance !== instance) return failed("disabled");
				const isOff = read.ok && this.note(read.body)?.on === false;
				return isOff ? failed("disabled") : read;
			})
			.finally(() => this.running.delete(key));
		this.running.set(key, answer);
		return answer;
	}

	private runCommand(line: string[], timeout: number): Promise<ServiceAnswer> {
		return new Promise((resolve) => {
			execFile(
				this.command,
				line,
				{
					env: this.env,
					timeout,
					killSignal: "SIGKILL",
					maxBuffer: MAX_OUTPUT,
				},
				(error, stdout) => {
					if (error?.code === "ENOENT") resolve(failed("no-service"));
					else resolve(readAnswer(stdout));
				},
			);
		});
	}

	private serve(target: PageTarget, ancestor: string) {
		type Served =
			| {
					ok: true;
					child: ChildProcess;
					view: NonNullable<ReturnType<typeof readView>>;
			  }
			| { ok: false; code: string };
		const instance = this.settings()?.instance;
		if (!instance) return Promise.resolve<Served>(failed("disabled"));
		const version =
			"revision" in target
				? ["--revision", String(target.revision)]
				: ["--publish-id", target.publish];
		const child = spawn(
			this.command,
			[
				"--instance",
				instance,
				"open",
				target.page,
				...version,
				"--for",
				String(SERVE_S),
				"--frame-ancestor",
				ancestor,
			],
			{ env: this.env, stdio: ["ignore", "pipe", "ignore"] },
		);
		this.starting.add(child);
		return new Promise<Served>((resolve) => {
			let text = "";
			let isDone = false;
			const finish = (served: Served) => {
				if (isDone) return;
				isDone = true;
				clearTimeout(timer);
				this.starting.delete(child);
				if (!served.ok) child.kill();
				resolve(served);
			};
			const read = (line: string) => {
				const answer = readAnswer(line);
				if (!answer.ok) return finish(answer);
				const view = readView(answer.body, target);
				finish(view ? { ok: true, child, view } : failed("mismatch"));
			};
			const timer = setTimeout(
				() => finish(failed("internal")),
				this.timeoutMs,
			);
			child.once("error", (error: NodeJS.ErrnoException) =>
				finish(failed(error.code === "ENOENT" ? "no-service" : "internal")),
			);
			child.once("close", () => read(text));
			child.stdout.setEncoding("utf8");
			child.stdout.on("data", (chunk: string) => {
				if (isDone) return;
				text += chunk;
				const end = text.indexOf("\n");
				if (end >= 0) read(text.slice(0, end));
				else if (text.length > MAX_RECEIPT) finish(failed("internal"));
			});
		});
	}

	private frameOf(view: LiveView): PageFrame | undefined {
		return view.owner.frames().find((frame) => frame.url.startsWith(view.url));
	}

	private stop(viewId: string): void {
		const view = this.views.get(viewId);
		if (!view) return;
		this.views.delete(viewId);
		view.close();
		if (this.views.size === 0 && this.scrollTimer) {
			clearInterval(this.scrollTimer);
			this.scrollTimer = null;
		}
	}
}

/** Null for a page that doesn't answer in time. */
const within = async (
	ms: number,
	answer: Promise<unknown> | undefined,
): Promise<unknown> => {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise((resolve) => {
		timer = setTimeout(resolve, ms, null);
	});
	return Promise.race([answer?.catch(() => null), late]).finally(() =>
		clearTimeout(timer),
	);
};

const isServed = (reader: Reader): reader is ServeChild =>
	reader instanceof ServeChild;

const hasEnded = (reader: Reader): boolean =>
	"hasEnded" in reader
		? reader.hasEnded
		: reader.exitCode !== null || reader.signalCode !== null;

/**
 * This workspace's versions of a page, or `not-found` for a page of another.
 * The command, unlike `serve`, also lists what other workspaces published to it.
 */
function historyIn(
	body: unknown,
	{ workspaceId, page }: PageRef,
): FleetPagesAnswer<FleetPageHistory> {
	const read = historyAnswer.safeParse(body);
	if (!read.success) return failed("internal");
	const { page: row } = read.data;
	const binding = bindingOf(workspaceId);
	if (row.page !== page || row.binding !== binding) return failed("not-found");
	const isOwn = (version: { binding?: string }) =>
		(version.binding ?? binding) === binding;
	const revisions = read.data.revisions.filter(isOwn);
	const queued = read.data.queued.filter(isOwn);
	const newest = revisions.at(-1);
	return {
		ok: true,
		value: {
			...toSummary(row),
			...(revisions.length < read.data.revisions.length && {
				latest: newest?.revision ?? null,
				updatedAt: newest?.committed_at ?? null,
			}),
			revisions: revisions.map((r) => ({
				revision: r.revision,
				publish: r.publish,
				title: r.title,
				committedAt: r.committed_at,
			})),
			queued: queued.map((q) => ({
				publish: q.publish,
				title: q.title,
				queuedAt: q.queued_at,
			})),
		},
	};
}

function titleOf(
	{ title, revisions, queued }: FleetPageHistory,
	view: { revision: number | null; publish: string },
): string {
	const version =
		revisions.find((r) => r.revision === view.revision) ??
		queued.find((q) => q.publish === view.publish);
	return version?.title ?? title;
}

const hasPublish = (
	{ revisions, queued }: FleetPageHistory,
	publish: string,
): boolean =>
	[...revisions, ...queued].some((version) => version.publish === publish);

function pickTarget(
	history: FleetPageHistory,
	{ page, revision, publish }: VersionInput,
): PageTarget | null {
	if (publish !== undefined) {
		return hasPublish(history, publish) ? { page, publish } : null;
	}
	if (revision !== undefined) {
		return history.revisions.some((r) => r.revision === revision)
			? { page, revision }
			: null;
	}
	if (history.latest !== null) return { page, revision: history.latest };
	const newest = history.queued.at(-1);
	return newest ? { page, publish: newest.publish } : null;
}
