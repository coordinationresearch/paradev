import { statSync } from "node:fs";
import { ServeChild, type ServeEnd } from "./serve-child";

const MINUTE_MS = 60_000;
const MAX_DEATHS = 3;
const MAX_RESTART_MS = 30_000;

export interface ServeKeeperOptions {
	command: string;
	env: Record<string, string>;
	startMs: number;
	/** The wait after a first death; each one after it doubles. */
	restartMs: number;
	now: () => number;
	/** The pages a process served went with it. */
	onEnd: (child: ServeChild) => void;
}

/**
 * Keeps one `serve` running: again after it dies, and a new one after a deploy.
 * Whenever it has none, the per-call commands answer instead.
 */
export class ServeKeeper {
	private child: ServeChild | null = null;
	private readonly draining = new Set<ServeChild>();
	/** The command file's time when `child` started, null for no file. */
	private startedFrom: number | null = null;
	/** The time of a command file that has no `serve`. */
	private unsupported: { modifiedAt: number | null } | null = null;
	private startedAt = 0;
	private deaths: number[] = [];
	private deathsInARow = 0;
	private hasGivenUp = false;
	private restart: ReturnType<typeof setTimeout> | null = null;

	constructor(private readonly options: ServeKeeperOptions) {}

	/** Null when the per-call commands have to do. */
	async current(instance: string): Promise<ServeChild | null> {
		const child = this.pick(instance);
		if (!child) return null;
		const isUp = await child.started;
		if (child === this.child) return isUp ? child : null;
		// Replaced during the wait: the new one takes the ask, unless it's for
		// another store.
		return this.child?.instance === instance ? this.current(instance) : null;
	}

	private pick(instance: string): ServeChild | null {
		if (this.hasGivenUp) return null;
		const modifiedAt = this.modifiedAt();
		// A deploy may have the file away for a moment.
		const isReplaced = modifiedAt !== null && modifiedAt !== this.startedFrom;
		if (this.child && (isReplaced || instance !== this.child.instance)) {
			this.retire();
		}
		if (!this.child) {
			if (this.restart) return null;
			if (this.unsupported?.modifiedAt === modifiedAt) return null;
			this.start(instance, modifiedAt);
		}
		return this.child;
	}

	/** Whether a process is up, so asking it often costs little. */
	get isReady(): boolean {
		return this.child?.isReady ?? false;
	}

	stop(): void {
		if (this.restart) clearTimeout(this.restart);
		this.restart = null;
		const { child } = this;
		this.child = null;
		child?.kill();
		for (const old of [...this.draining]) old.kill();
	}

	private start(instance: string, modifiedAt: number | null): void {
		this.startedFrom = modifiedAt;
		this.unsupported = null;
		this.startedAt = this.options.now();
		const { command, env, startMs } = this.options;
		this.child = new ServeChild({
			command,
			instance,
			env,
			startMs,
			onEnd: (child, why) => this.ended(child, why),
		});
	}

	private retire(): void {
		const { child } = this;
		if (!child) return;
		this.child = null;
		if (child.isReady) {
			this.draining.add(child);
			child.drain();
		} else child.kill();
	}

	private ended(child: ServeChild, why: ServeEnd): void {
		this.draining.delete(child);
		const isDeath = child === this.child;
		if (isDeath) {
			this.child = null;
			if (why === "unsupported") {
				this.unsupported = { modifiedAt: this.startedFrom };
			} else this.died(child.instance);
		}
		this.options.onEnd(child);
	}

	private died(instance: string): void {
		const { now, restartMs } = this.options;
		const at = now();
		const isFresh = at - this.startedAt >= MINUTE_MS;
		this.deathsInARow = isFresh ? 1 : this.deathsInARow + 1;
		this.deaths = [...this.deaths.filter((t) => at - t < MINUTE_MS), at];
		if (this.deaths.length >= MAX_DEATHS) {
			this.hasGivenUp = true;
			return;
		}
		const wait = Math.min(
			MAX_RESTART_MS,
			restartMs * 2 ** (this.deathsInARow - 1),
		);
		this.restart = setTimeout(() => {
			this.restart = null;
			this.start(instance, this.modifiedAt());
		}, wait);
	}

	private modifiedAt(): number | null {
		try {
			return statSync(this.options.command).mtimeMs;
		} catch {
			return null;
		}
	}
}
