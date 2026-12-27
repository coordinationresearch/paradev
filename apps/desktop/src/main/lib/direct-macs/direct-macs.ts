// Fleet: which other Macs get a direct link, and the links themselves.
import { EventEmitter } from "node:events";
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseHostRoutingKey } from "@superset/shared/host-routing";
import type { DirectTable } from "shared/types/direct-macs";
import type { FleetHost } from "../fleet-hosts/fleet-hosts";
import {
	type DirectConfig,
	readDirectConfig,
	writeDirectState,
} from "./direct-config";
import { DirectLink, type HostProbe, type LinkSession } from "./direct-link";
import { createGateway, type Gateway } from "./gateway";
import { isSafeAlias, type SshSessionOptions } from "./ssh-session";

export interface DirectMacsDeps {
	configPath: string;
	statePath: string;
	/** Holds one folder per running app, named by its pid. */
	socketRoot: string;
	ownHostId: string;
	origins: ReadonlySet<string>;
	readHosts(): Promise<Record<string, FleetHost>>;
	openSession(options: SshSessionOptions): LinkSession;
	probe: HostProbe;
	log(message: string): void;
	/** The main process's own delay, for the state file. */
	loopDelayMs(): number;
}

interface Entry {
	userId: string;
	alias: string;
	name: string;
	link: DirectLink;
	gateway: Gateway | null;
	lastState: string;
}

const STATE_REFRESH_MS = 60_000;

function isRunning(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === "EPERM";
	}
}

/** Removes the folders of apps that crashed. */
export function sweepSocketRoot(root: string): void {
	let names: string[] = [];
	try {
		names = readdirSync(root);
	} catch {
		return;
	}
	for (const name of names) {
		if (/^\d+$/.test(name) && !isRunning(Number(name))) {
			rmSync(join(root, name), { recursive: true, force: true });
		}
	}
}

export class DirectMacs extends EventEmitter<{ table: [DirectTable] }> {
	private config: DirectConfig = { enabled: false, except: [] };
	private hosts: Record<string, FleetHost> = {};
	private readonly entries = new Map<string, Entry>();
	private folders = 0;
	private stateTimer: NodeJS.Timeout | null = null;

	constructor(private readonly deps: DirectMacsDeps) {
		super();
		this.setMaxListeners(0);
	}

	/** Reads the switch and the Mac list again, and drops what they no longer allow. */
	async reload(): Promise<void> {
		this.config = readDirectConfig(this.deps.configPath);
		this.hosts = this.config.enabled ? await this.deps.readHosts() : {};
		for (const [key, entry] of this.entries) {
			const hostId = parseHostRoutingKey(key)?.machineId ?? "";
			if (this.aliasFor(hostId) !== entry.alias) this.remove(key, "turned off");
		}
		if (this.config.enabled && !this.stateTimer) {
			this.stateTimer = setInterval(() => this.writeState(), STATE_REFRESH_MS);
			this.stateTimer.unref();
		} else if (!this.config.enabled && this.stateTimer) {
			clearInterval(this.stateTimer);
			this.stateTimer = null;
		}
		this.publish();
	}

	table(): DirectTable {
		return {
			enabled: this.config.enabled,
			hostIds: Object.keys(this.hosts).filter(
				(hostId) => this.aliasFor(hostId) !== null,
			),
			routes: [...this.entries].map(([routingKey, { link, gateway }]) => ({
				routingKey,
				state: gateway ? link.state : "off",
				port: gateway?.port ?? null,
				capability: gateway?.capability ?? null,
			})),
		};
	}

	/** A window reached for this Mac, and the relay has let its user in. */
	want(routingKey: string, userId: string): void {
		const key = parseHostRoutingKey(routingKey);
		const alias = key && this.aliasFor(key.machineId);
		if (!key || !alias || userId === "") return;
		const known = this.entries.get(routingKey);
		if (known && known.userId !== userId) {
			this.remove(routingKey, "the account changed");
		}
		const entry = this.entries.get(routingKey) ?? this.add(routingKey, userId);
		entry?.link.want();
	}

	/** The relay refused this user. */
	refuse(routingKey: string): void {
		this.remove(routingKey, "the relay refused access");
	}

	suspect(routingKey: string): void {
		this.entries.get(routingKey)?.link.suspect("a window's request failed");
	}

	/** The Mac woke or changed networks. */
	nudge(): void {
		for (const { link } of this.entries.values()) link.nudge();
	}

	stopAll(reason: string): void {
		for (const key of [...this.entries.keys()]) this.remove(key, reason);
	}

	private aliasFor(hostId: string): string | null {
		if (!this.config.enabled || hostId === this.deps.ownHostId) return null;
		if (this.config.except.includes(hostId)) return null;
		const alias = Object.hasOwn(this.hosts, hostId)
			? this.hosts[hostId]?.ssh
			: null;
		return alias && isSafeAlias(alias) ? alias : null;
	}

	private add(routingKey: string, userId: string): Entry | null {
		const key = parseHostRoutingKey(routingKey);
		const alias = key && this.aliasFor(key.machineId);
		if (!key || !alias) return null;
		const link = new DirectLink({
			machineId: key.machineId,
			openSession: () => {
				const dir = join(
					this.deps.socketRoot,
					String(process.pid),
					String(++this.folders),
				);
				mkdirSync(dir, { recursive: true, mode: 0o700 });
				return this.deps.openSession({
					alias,
					organizationId: key.organizationId,
					dir,
				});
			},
			probe: this.deps.probe,
			now: Date.now,
			schedule: (ms, run) => {
				const timer = setTimeout(run, ms);
				timer.unref();
				return () => clearTimeout(timer);
			},
			random: Math.random,
			inUse: () => (entry.gateway?.sockets() ?? 0) > 0,
		});
		const entry: Entry = {
			userId,
			alias,
			name: this.hosts[key.machineId]?.name ?? alias,
			link,
			gateway: null,
			lastState: "",
		};
		this.entries.set(routingKey, entry);
		link.onChange(() => {
			if (link.state === "down" || link.state === "off") {
				entry.gateway?.dropAll();
			}
			if (entry.lastState !== link.state) {
				entry.lastState = link.state;
				this.deps.log(`${entry.name}: ${link.state} (${link.reason})`);
			}
			this.publish();
		});
		createGateway({
			origins: this.deps.origins,
			userId: () => entry.userId,
			upstream: () => link.current(),
			onFailure: (reason) => link.suspect(reason),
		}).then(
			(gateway) => {
				if (this.entries.get(routingKey) !== entry) {
					gateway.close();
					return;
				}
				entry.gateway = gateway;
				this.publish();
			},
			() => this.remove(routingKey, "no local port"),
		);
		return entry;
	}

	private remove(routingKey: string, reason: string): void {
		const entry = this.entries.get(routingKey);
		if (!entry) return;
		this.entries.delete(routingKey);
		entry.link.stop(reason);
		entry.gateway?.close();
		this.publish();
	}

	private publish(): void {
		this.emit("table", this.table());
		this.writeState();
	}

	/** Never a secret, port or capability. */
	private writeState(): void {
		writeDirectState(this.deps.statePath, {
			at: new Date().toISOString(),
			enabled: this.config.enabled,
			loopDelayP95Ms: Math.round(this.deps.loopDelayMs()),
			macs: [...this.entries].map(([key, { name, link, gateway }]) => ({
				hostId: parseHostRoutingKey(key)?.machineId,
				name,
				path: link.state === "up" ? "direct" : "relay",
				state: link.state,
				reason: link.reason,
				since: new Date(link.since).toISOString(),
				lastAnswer: link.lastAnswerAt
					? new Date(link.lastAnswerAt).toISOString()
					: null,
				sockets: gateway?.sockets() ?? 0,
				...gateway?.counts,
			})),
		});
	}
}
