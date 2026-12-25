import { type ChildProcess, execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type {
	FleetPageHistory,
	FleetPageOpened,
	FleetPageRead,
	FleetPageSummary,
	FleetPagesAnswer,
	FleetPagesStatus,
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
} from "./contract";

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
const STATUS_MS = 10_000;
/** How long a service that stopped answering keeps the last status. */
const KEEP_STATUS_MS = 60_000;
/** The reader ends with the app; this ends one the app lost track of. */
const SERVE_S = 12 * 60 * 60;
const SCROLL_MS = 2_000;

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
	now?: () => number;
}

interface PageRef {
	workspaceId: string;
	page: string;
}

interface OpenInput extends PageRef {
	paneId: string;
	revision?: number;
	publish?: string;
}

interface LiveView {
	key: string;
	owner: PageOwner;
	child: ChildProcess;
	url: string;
	position: string;
	loaded: boolean;
}

const failed = (code: string) => ({ ok: false as const, code });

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
 * The private pages on this Mac. It runs Fleet's page service for each read,
 * and one reader process for each page on screen. Off until the settings file
 * and the service both say on.
 */
export class FleetPages {
	private readonly settingsPath: string;
	private readonly command: string;
	private readonly env: Record<string, string>;
	private readonly timeoutMs: number;
	private readonly syncTimeoutMs: number;
	private readonly now: () => number;
	private readonly running = new Map<string, Promise<ServiceAnswer>>();
	private readonly views = new Map<string, LiveView>();
	private readonly turns = new Map<string, number>();
	private readonly positions = new Map<string, [number, number]>();
	private starting = new Set<ChildProcess>();
	private turn = 0;
	private lastStatus: {
		at: number;
		instance: string;
		value: FleetPagesStatus;
	} | null = null;
	private scrollTimer: ReturnType<typeof setInterval> | null = null;

	constructor(options: FleetPagesOptions = {}) {
		this.settingsPath = options.settingsPath ?? SETTINGS_PATH;
		this.command = options.command ?? COMMAND;
		this.env = serviceEnv(options.env ?? {});
		this.timeoutMs = options.timeoutMs ?? 10_000;
		this.syncTimeoutMs = options.syncTimeoutMs ?? 60_000;
		this.now = options.now ?? Date.now;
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
		const answer = await this.run(["readiness"]);
		if (!this.settings()) return this.turnedOff();
		const read = answer.ok && readinessAnswer.safeParse(answer.body);
		if (!read || !read.success) {
			const isGone = !answer.ok && answer.code === "no-service";
			const isRecent = last && this.now() - last.at < KEEP_STATUS_MS;
			if (isGone) return this.turnedOff();
			return isRecent ? last.value : { ...this.turnedOff(), noAnswer: true };
		}
		const { service } = read.data;
		if (!service.enabled) return this.turnedOff();
		const value: FleetPagesStatus = {
			on: true,
			ageS:
				service.role === "authority"
					? 0
					: service.confirmed_at === null
						? null
						: service.age,
		};
		this.lastStatus = { at: this.now(), instance: settings.instance, value };
		return value;
	}

	async list(
		workspaceId: string,
	): Promise<FleetPagesAnswer<FleetPageSummary[]>> {
		const status = await this.status();
		if (!status.on) return failed(whyOff(status));
		const binding = `paradev:${workspaceId}`;
		const answer = await this.run(["list", "--binding", binding]);
		if (!answer.ok) return answer;
		const read = listAnswer.safeParse(answer.body);
		if (!read.success) return failed("internal");
		const pages = read.data.pages
			.filter((row) => row.binding === binding)
			.map(toSummary);
		return { ok: true, value: pages };
	}

	async read(
		input: PageRef & { viewId?: string },
	): Promise<FleetPagesAnswer<FleetPageRead>> {
		const status = await this.status();
		if (!status.on) return failed(whyOff(status));
		const history = await this.history(input);
		if (!history.ok) return history;
		return {
			ok: true,
			value: {
				history: history.value,
				ageS: status.ageS,
				serving: input.viewId !== undefined && this.views.has(input.viewId),
			},
		};
	}

	/**
	 * Null when this workspace's page has this version on this Mac, after one
	 * pull for a version that isn't here yet; else why not.
	 */
	async whyMissing({
		revision,
		...ref
	}: PageRef & { revision: number }): Promise<string | null> {
		const status = await this.status();
		if (!status.on) return whyOff(status);
		const look = async () => {
			const history = await this.history(ref);
			if (!history.ok) return history.code;
			const { revisions } = history.value;
			return revisions.some((r) => r.revision === revision)
				? null
				: "not-found";
		};
		const code = await look();
		if (code !== "not-found") return code;
		await this.sync();
		return look();
	}

	/** The newest request for a pane wins; an older one answers `superseded`. */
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
		const status = await this.status();
		if (!status.on) return failed(whyOff(status));
		const read = await this.history(input);
		if (isStale()) return failed("superseded");
		if (!read.ok) return read;
		const history = read.value;
		const target = pickTarget(history, input);
		if (!target) return failed("not-found");
		if (this.views.size + this.starting.size >= MAX_VIEWS) {
			return failed("busy");
		}

		const served = await this.serve(target, ancestor);
		if (!served.ok) return isStale() ? failed("superseded") : served;
		const { child, view } = served;
		if (isStale() || !this.settings()) {
			child.kill();
			return failed("superseded");
		}
		if (child.exitCode !== null || child.signalCode !== null) {
			return failed("internal");
		}
		for (const [id, live] of this.views) if (live.key === key) this.stop(id);
		const id = randomUUID();
		this.views.set(id, {
			key,
			owner,
			child,
			url: view.url,
			position: `${input.page}/${view.revision ?? view.publish}`,
			loaded: false,
		});
		child.once("exit", () => this.stop(id));
		this.scrollTimer ??= setInterval(() => void this.keepScroll(), SCROLL_MS);
		this.scrollTimer.unref?.();
		return {
			ok: true,
			value: {
				history,
				ageS: status.ageS,
				view: { id, title: titleOf(history, view), ...view },
			},
		};
	}

	/** Pulls what this Mac is missing. */
	async sync(): Promise<FleetPagesAnswer<null>> {
		if (!(await this.status()).on) return failed("disabled");
		const answer = await this.run(["sync"], this.syncTimeoutMs);
		this.lastStatus = null;
		return answer.ok ? { ok: true, value: null } : answer;
	}

	/** Drops a pane's page, and any open still on its way to it. */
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
		this.turns.clear();
		for (const child of this.starting) child.kill();
		for (const id of [...this.views.keys()]) this.stop(id);
	}

	/** Puts a page that finished loading where it was last read. */
	async loaded(ownerId: number, viewId: string): Promise<void> {
		const view = this.views.get(viewId);
		if (view?.owner.id !== ownerId) return;
		const [x, y] = this.positions.get(view.position) ?? [0, 0];
		if (x || y) {
			await this.frameOf(view)
				?.executeJavaScript(`scrollTo(${x}, ${y})`)
				.catch(() => {});
		}
		view.loaded = true;
	}

	/** Remembers where each page on screen is scrolled to. */
	async keepScroll(): Promise<void> {
		for (const view of [...this.views.values()]) {
			if (!view.loaded) continue;
			const at = await this.frameOf(view)
				?.executeJavaScript("[scrollX, scrollY]")
				.catch(() => null);
			if (!Array.isArray(at) || at.length !== 2) continue;
			if (!at.every((n) => Number.isFinite(n))) continue;
			this.positions.delete(view.position);
			this.positions.set(view.position, [Number(at[0]), Number(at[1])]);
			for (const oldest of this.positions.keys()) {
				if (this.positions.size <= MAX_POSITIONS) break;
				this.positions.delete(oldest);
			}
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
			if (view.owner.id === ownerId && view.url === target) return true;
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
		this.stopAll();
		return { on: false };
	}

	private async history({
		workspaceId,
		page,
	}: PageRef): Promise<FleetPagesAnswer<FleetPageHistory>> {
		const answer = await this.run(["history", page]);
		if (!answer.ok) return answer;
		const read = historyAnswer.safeParse(answer.body);
		if (!read.success) return failed("internal");
		const { page: row, revisions, queued } = read.data;
		if (row.page !== page || row.binding !== `paradev:${workspaceId}`) {
			return failed("not-found");
		}
		return {
			ok: true,
			value: {
				...toSummary(row),
				revisions: revisions.map((r) => ({
					revision: r.revision,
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

	private run(
		args: string[],
		timeout = this.timeoutMs,
	): Promise<ServiceAnswer> {
		const instance = this.settings()?.instance;
		if (!instance) return Promise.resolve(failed("disabled"));
		const line = ["--instance", instance, ...args];
		const key = line.join(" ");
		const already = this.running.get(key);
		if (already) return already;
		const answer = new Promise<ServiceAnswer>((resolve) => {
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
		})
			// Turned off, or moved to another store, while the service answered.
			.then((read) =>
				this.settings()?.instance === instance ? read : failed("disabled"),
			)
			.finally(() => this.running.delete(key));
		this.running.set(key, answer);
		return answer;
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
		view.child.kill();
		if (this.views.size === 0 && this.scrollTimer) {
			clearInterval(this.scrollTimer);
			this.scrollTimer = null;
		}
	}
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

function pickTarget(
	history: FleetPageHistory,
	{ page, revision, publish }: OpenInput,
): PageTarget | null {
	if (publish !== undefined) return { page, publish };
	if (revision !== undefined) {
		return history.revisions.some((r) => r.revision === revision)
			? { page, revision }
			: null;
	}
	if (history.latest !== null) return { page, revision: history.latest };
	const newest = history.queued.at(-1);
	return newest ? { page, publish: newest.publish } : null;
}
