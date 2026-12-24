// Fleet: one Mac's direct link, from asking for it to losing it.
import type { DirectState } from "shared/types/direct-macs";
import type { HostServiceManifest } from "../host-service-manifest";

export type FarManifest = Pick<
	HostServiceManifest,
	"pid" | "endpoint" | "authToken" | "organizationId"
>;

/** One `ssh` child to the other Mac. */
export interface LinkSession {
	ping(): Promise<void>;
	readManifest(): Promise<FarManifest>;
	/** Forwards the far loopback port to a new Unix socket and returns its path. */
	forward(port: number): Promise<string>;
	kill(): void;
	readonly exited: Promise<string>;
}

export interface HostProbe {
	/** The public health check: sends no credential. */
	pid(socketPath: string): Promise<number>;
	hostId(socketPath: string, secret: string): Promise<string>;
}

export interface Upstream {
	socketPath: string;
	secret: string;
}

export interface DirectLinkDeps {
	machineId: string;
	openSession(): LinkSession;
	probe: HostProbe;
	now(): number;
	schedule(ms: number, run: () => void): () => void;
	random(): number;
	/** True while something is open over the link, such as a quiet terminal. */
	inUse(): boolean;
}

const CONNECT_LIMIT_MS = 20_000;
const VERIFY_LIMIT_MS = 15_000;
const HEARTBEAT_MS = 5_000;
/** Wall-clock age of the last answer past which the link isn't trusted. */
export const HEARTBEAT_MAX_AGE_MS = 8_000;
const RECHECK_LIMIT_MS = 6_000;
const IDLE_LIMIT_MS = 15 * 60_000;
const DEMAND_MS = 60_000;
const BACKOFF_MS = [2_000, 5_000, 15_000, 60_000, 300_000];
const STEADY_MS = 60_000;
const DROP_WINDOW_MS = 10 * 60_000;
const DROPS_BEFORE_HOLD = 3;
const NUDGE_GAP_MS = 10_000;

class WrongMac extends Error {}

export class DirectLink {
	state: DirectState = "off";
	reason = "not asked for";
	since: number;
	lastAnswerAt = 0;

	private upstream: Upstream | null = null;
	private manifest: FarManifest | null = null;
	private session: LinkSession | null = null;
	/** Bumped whenever a session is replaced, so late answers are ignored. */
	private run = 0;
	private lastWantedAt = Number.NEGATIVE_INFINITY;
	private lastNudgeAt = Number.NEGATIVE_INFINITY;
	private nextAttemptAt = 0;
	/** After repeated drops, not even a wake or a new network tries sooner. */
	private heldUntil = 0;
	private failures = 0;
	private upSince = 0;
	private drops: number[] = [];
	private wrongMac = false;
	private cancelTimer: () => void = () => {};
	private readonly listeners = new Set<() => void>();

	constructor(private readonly deps: DirectLinkDeps) {
		this.since = deps.now();
	}

	onChange(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	/** Someone tried to reach this Mac. */
	want(): void {
		this.lastWantedAt = this.deps.now();
		if (this.wrongMac) return;
		if (this.state === "off") {
			void this.connect();
		} else if (this.state === "down" && this.deps.now() >= this.nextAttemptAt) {
			void this.connect();
		}
	}

	/** Where new work goes, or null when it belongs on the relay. */
	current(): Upstream | null {
		if (this.state !== "up") return null;
		// Asked on every request, so the first one after a sleep is caught here.
		if (this.deps.now() - this.lastAnswerAt > HEARTBEAT_MAX_AGE_MS) {
			this.suspect("no heartbeat");
			return null;
		}
		return this.upstream;
	}

	suspect(reason: string): void {
		if (this.state !== "up") return;
		this.set("suspect", reason);
		void this.recheck();
	}

	/** The Mac woke or the network changed. */
	nudge(): void {
		if (this.state === "up") {
			this.suspect("woke or changed network");
			return;
		}
		const now = this.deps.now();
		if (now < this.heldUntil) return;
		if (this.state !== "down" || now - this.lastNudgeAt < NUDGE_GAP_MS) return;
		if (now - this.lastWantedAt > DEMAND_MS) return;
		this.lastNudgeAt = now;
		void this.connect();
	}

	stop(reason: string): void {
		this.end();
		this.failures = 0;
		this.drops = [];
		this.nextAttemptAt = 0;
		this.heldUntil = 0;
		this.wrongMac = false;
		this.set("off", reason);
	}

	private set(state: DirectState, reason: string): void {
		this.reason = reason;
		if (this.state !== state) {
			this.state = state;
			this.since = this.deps.now();
		}
		for (const listener of [...this.listeners]) listener();
	}

	private end(): void {
		this.run++;
		this.cancelTimer();
		this.cancelTimer = () => {};
		this.upstream = null;
		this.manifest = null;
		const session = this.session;
		this.session = null;
		session?.kill();
	}

	private async connect(): Promise<void> {
		this.end();
		const run = this.run;
		this.set("connecting", "starting ssh");
		let session: LinkSession;
		try {
			session = this.deps.openSession();
		} catch {
			this.fail("ssh could not start");
			return;
		}
		this.session = session;
		void session.exited.then((reason) => {
			if (run === this.run) this.fail(reason);
		});
		try {
			await this.within(CONNECT_LIMIT_MS, session.ping());
		} catch {
			if (run === this.run) this.fail("ssh did not answer");
			return;
		}
		if (run === this.run) await this.verify(run, session);
	}

	/** Proves the far end is the expected Mac before any secret is sent. */
	private async verify(run: number, session: LinkSession): Promise<void> {
		this.cancelTimer();
		this.upstream = null;
		this.set("verifying", "checking the other Mac");
		try {
			const upstream = await this.within(
				VERIFY_LIMIT_MS,
				(async () => {
					const manifest = await session.readManifest();
					const socketPath = await session.forward(
						Number(new URL(manifest.endpoint).port),
					);
					if ((await this.deps.probe.pid(socketPath)) !== manifest.pid) {
						throw new Error("another process answered");
					}
					const hostId = await this.deps.probe.hostId(
						socketPath,
						manifest.authToken,
					);
					if (hostId !== this.deps.machineId) throw new WrongMac();
					return { manifest, socketPath };
				})(),
			);
			if (run !== this.run) return;
			this.manifest = upstream.manifest;
			this.upstream = {
				socketPath: upstream.socketPath,
				secret: upstream.manifest.authToken,
			};
			this.lastAnswerAt = this.deps.now();
			this.upSince = this.deps.now();
			this.set("up", "healthy");
			this.beat(run, session);
		} catch (error) {
			if (run !== this.run) return;
			if (error instanceof WrongMac) {
				this.end();
				this.wrongMac = true;
				this.set("off", "the ssh name reaches a different Mac");
				return;
			}
			this.fail("could not verify the other Mac");
		}
	}

	private beat(run: number, session: LinkSession): void {
		this.cancelTimer = this.deps.schedule(HEARTBEAT_MS, () => {
			if (run !== this.run || this.state !== "up") return;
			if (
				!this.deps.inUse() &&
				this.deps.now() - this.lastWantedAt > IDLE_LIMIT_MS
			) {
				this.end();
				this.set("off", "unused for 15 minutes");
				return;
			}
			const asked = this.deps.now();
			this.within(HEARTBEAT_MAX_AGE_MS - HEARTBEAT_MS, session.ping()).then(
				() => {
					if (run !== this.run || this.state !== "up") return;
					// A sleep between question and answer proves nothing about now.
					if (this.deps.now() - asked > HEARTBEAT_MAX_AGE_MS) {
						this.suspect("no heartbeat");
						return;
					}
					this.lastAnswerAt = this.deps.now();
					this.beat(run, session);
				},
				() => {
					if (run === this.run) this.suspect("no heartbeat");
				},
			);
			// A restarted host can keep its port and answer everything "not signed
			// in". A failed read says nothing: the ping decides if the link lives.
			session.readManifest().then(
				({ pid, authToken }) => {
					if (run !== this.run || this.state !== "up") return;
					if (
						pid !== this.manifest?.pid ||
						authToken !== this.manifest.authToken
					) {
						this.suspect("the host restarted");
					}
				},
				() => {},
			);
		});
	}

	private async recheck(): Promise<void> {
		const { run, session, upstream, manifest } = this;
		this.cancelTimer();
		if (!session || !upstream || !manifest) return;
		try {
			// The heartbeat alone passes when the host accepts and never answers.
			const [, pid, now] = await this.within(
				RECHECK_LIMIT_MS,
				Promise.all([
					session.ping(),
					// Refused at once: the host is restarting, so read its new manifest.
					this.deps.probe.pid(upstream.socketPath).catch(() => null),
					session.readManifest(),
				]),
			);
			if (run !== this.run || this.state !== "suspect") return;
			if (
				pid !== manifest.pid ||
				now.pid !== manifest.pid ||
				now.authToken !== manifest.authToken
			) {
				await this.verify(run, session);
				return;
			}
			this.lastAnswerAt = this.deps.now();
			this.set("up", "healthy");
			this.beat(run, session);
		} catch {
			if (run === this.run) this.fail("stopped answering");
		}
	}

	private fail(reason: string): void {
		const now = this.deps.now();
		if (this.upSince > 0) {
			if (now - this.upSince >= STEADY_MS) this.failures = 0;
			this.drops = [
				...this.drops.filter((at) => now - at < DROP_WINDOW_MS),
				now,
			];
			this.upSince = 0;
		}
		this.end();
		const step =
			BACKOFF_MS[Math.min(this.failures, BACKOFF_MS.length - 1)] ?? 0;
		this.failures++;
		let wait = step * (0.8 + this.deps.random() * 0.4);
		if (this.drops.length >= DROPS_BEFORE_HOLD) {
			wait = DROP_WINDOW_MS;
			this.heldUntil = now + wait;
			this.drops = [];
		}
		this.nextAttemptAt = now + wait;
		this.set("down", reason);
		this.cancelTimer = this.deps.schedule(wait, () => {
			if (this.state !== "down") return;
			if (this.deps.now() - this.lastWantedAt > DEMAND_MS) return;
			void this.connect();
		});
	}

	private within<T>(ms: number, work: Promise<T>): Promise<T> {
		return new Promise((resolve, reject) => {
			const cancel = this.deps.schedule(ms, () =>
				reject(new Error("timed out")),
			);
			work.then(resolve, reject).finally(cancel);
		});
	}
}
