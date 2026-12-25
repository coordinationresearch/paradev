/**
 * Fleet: the coordinator supervises only a host-service it spawned. One it adopted from another app (the
 * official app, when it started first) has no exit handler, so when that app quit or restarted its host this
 * app kept a dead port and every terminal stayed blank until it was restarted by hand. This watch checks each
 * adopted host every few seconds and hands a lost one back to the coordinator, which starts or adopts a host
 * the way it does at startup. Terminals live in the pty-daemon, which outlives any host, so they reattach.
 *
 * It calls a host lost only on proof the process is gone or replaced, never because it answers slowly: a second
 * host started beside a live one would share its pty-daemon.
 */

export interface WatchedHost {
	pid: number;
	port: number;
	secret: string;
	status: string;
	owned: boolean;
	/** For an adopted host, the manifest's startedAt when it was adopted. */
	spawnedAt: number;
}

/** What `ps` says about a pid; null when it can't tell. */
export interface HostProcessIdentity {
	elapsedMs: number;
	command: string;
}

export type AdoptedHostVerdict =
	| { kind: "keep" }
	| { kind: "identify" }
	| { kind: "lost"; reason: string };

/** Only adopted, running hosts are watched: an owned child reports its own exit, a starting one through start(). */
export function isWatched(host: WatchedHost): boolean {
	return !host.owned && host.status === "running";
}

export function judgeAdoptedHost(
	host: WatchedHost,
	manifest: { pid: number; startedAt: number } | null,
	alive: boolean,
): AdoptedHostVerdict {
	if (!isWatched(host)) return { kind: "keep" };
	if (!alive)
		return { kind: "lost", reason: `adopted host pid ${host.pid} exited` };
	// A host keeps its startedAt when it rewrites its manifest, so a new one means a new host, even on a reused pid.
	if (
		manifest &&
		(manifest.pid !== host.pid || manifest.startedAt !== host.spawnedAt)
	) {
		return {
			kind: "lost",
			reason: `adopted host pid ${host.pid} was replaced by pid ${manifest.pid}`,
		};
	}
	// The pid lives with no manifest: a host its app is stopping (it dies within seconds), a host that will
	// rewrite its manifest (every 15 s), or a reused pid. Only the process itself tells them apart.
	return manifest ? { kind: "keep" } : { kind: "identify" };
}

/** The manifest is written after the host is up, so its process is a little older than startedAt, never younger. */
const MAX_OLDER_MS = 10 * 60_000;
const MAX_YOUNGER_MS = 60_000;

/** False only when `ps` shows the pid is now some other process; unknown counts as the same host. */
export function isSameHost(
	host: WatchedHost,
	identity: HostProcessIdentity | null,
	scriptName: string,
	now: number,
): boolean {
	if (!identity) return true;
	const startedAt = now - identity.elapsedMs;
	return (
		identity.command.includes(scriptName) &&
		startedAt >= host.spawnedAt - MAX_OLDER_MS &&
		startedAt <= host.spawnedAt + MAX_YOUNGER_MS
	);
}

/**
 * Whether the startup reaper may SIGKILL an unanswering host. A named build shares its host with the official
 * app: one a live app still parents (not launchd, not this app) is never ours to kill, and a second host started
 * beside it would share its pty-daemon, so the caller waits for it instead. ppid unknown counts as parented.
 */
export function mayReapHost({
	sharedHost,
	ppid,
	ownPid,
}: {
	sharedHost: boolean;
	ppid: number | undefined;
	ownPid: number;
}): boolean {
	return !sharedHost || ppid === 1 || ppid === ownPid;
}

export const ADOPTED_HOST_CHECK_MS = 3_000;
/** With the manifest still naming it, a reused pid needs a crash that left the manifest; check it each minute. */
export const IDENTIFY_EVERY_CHECKS = 20;

export interface AdoptedHostWatchDeps {
	hosts: () => Iterable<[string, WatchedHost]>;
	readManifest: (
		organizationId: string,
	) => { pid: number; startedAt: number } | null;
	isAlive: (pid: number) => boolean;
	identify: (pid: number) => Promise<HostProcessIdentity | null>;
	/** The host-service script every host's command line names. */
	scriptName: string;
	onLost: (organizationId: string, host: WatchedHost, reason: string) => void;
	now?: () => number;
	setInterval?: (run: () => void, ms: number) => { unref?: () => void };
	clearInterval?: (timer: unknown) => void;
}

export class AdoptedHostWatch {
	private timer: { unref?: () => void } | null = null;
	private checking = false;
	private checks = 0;

	constructor(private readonly deps: AdoptedHostWatchDeps) {}

	get running(): boolean {
		return this.timer !== null;
	}

	start(): void {
		if (this.timer) return;
		const every = this.deps.setInterval ?? setInterval;
		this.timer = every(() => void this.check(), ADOPTED_HOST_CHECK_MS);
		// The watch must not keep the app alive on quit.
		this.timer.unref?.();
	}

	stop(): void {
		if (!this.timer) return;
		(this.deps.clearInterval ?? clearInterval)(this.timer as never);
		this.timer = null;
	}

	async check(): Promise<void> {
		if (this.checking) return;
		this.checking = true;
		const periodic = this.checks++ % IDENTIFY_EVERY_CHECKS === 0;
		try {
			for (const [organizationId, host] of [...this.deps.hosts()]) {
				if (!isWatched(host)) continue;
				const verdict = judgeAdoptedHost(
					host,
					this.deps.readManifest(organizationId),
					this.deps.isAlive(host.pid),
				);
				if (verdict.kind === "lost") {
					this.deps.onLost(organizationId, host, verdict.reason);
				} else if (verdict.kind === "identify" || periodic) {
					const identity = await this.deps.identify(host.pid);
					const now = (this.deps.now ?? Date.now)();
					if (!isSameHost(host, identity, this.deps.scriptName, now)) {
						this.deps.onLost(
							organizationId,
							host,
							`adopted host pid ${host.pid} is now another process`,
						);
					}
				}
			}
		} finally {
			this.checking = false;
		}
	}
}
