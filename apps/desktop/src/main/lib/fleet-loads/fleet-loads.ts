import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { cpus, homedir, hostname, loadavg } from "node:os";
import { join } from "node:path";
import { z } from "zod";

/** Fleet keeps each other Mac's last good reading here, about every 10 s. */
const LOADS_PATH = join(homedir(), ".local/state/mac-load/remote-last.json");
const HOSTS_PATH = join(homedir(), ".config/fleet/hosts.json");
const POLL_MS = 5_000;
/** Fleet's load cap stops trusting a reading at the same age. */
const STALE_S = 90;
/** Load per core, the same lines as `LOAD_AMBER` and `LOAD_RED` in Fleet. */
const BUSY = 2;
const OVERLOADED = 4;

export type LoadLevel = "ok" | "busy" | "overloaded";

/** A Mac's load now; a Mac whose reading is missing or old has none. */
export interface FleetLoad {
	hostId: string;
	/** The higher of the 1 and 5 minute loads per core, rounded down to 0.1. */
	perCore: number;
	level: LoadLevel;
}

const jsonObject = z.record(z.string(), z.unknown());
const loadEntry = z.object({
	ts: z.number(),
	data: z.object({
		cores: z.number().positive(),
		load: z
			.tuple([z.number().nonnegative(), z.number().nonnegative()])
			.rest(z.number()),
	}),
});
const hostEntry = z.object({ host_id: z.string().min(1) });

const namedHost = z.object({ hostnames: z.array(z.string()) });

const levelOf = (perCore: number): LoadLevel =>
	perCore >= OVERLOADED ? "overloaded" : perCore >= BUSY ? "busy" : "ok";

/** Fleet names a Mac by its key in `hosts.json`; ParaDev by its host id. */
export function readLoads(
	loads: Record<string, unknown>,
	hosts: Record<string, unknown>,
	nowS: number,
): FleetLoad[] {
	return Object.entries(loads).flatMap(([key, value]) => {
		const host = hostEntry.safeParse(hosts[key]);
		const entry = loadEntry.safeParse(value);
		if (!host.success || !entry.success) return [];
		const { ts, data } = entry.data;
		const age = nowS - ts;
		if (age < 0 || age > STALE_S) return [];
		const perCore = Math.max(data.load[0], data.load[1]) / data.cores;
		return [
			{
				hostId: host.data.host_id,
				perCore: Math.floor(perCore * 10) / 10,
				level: levelOf(perCore),
			},
		];
	});
}

/** This Mac's reading, under its key in `hosts.json`; Fleet's file has only the others. */
export function ownReading(
	hosts: Record<string, unknown>,
	name: string,
	load: number[],
	cores: number,
	nowS: number,
): Record<string, unknown> {
	const short = name.split(".")[0];
	const key = Object.keys(hosts).find((candidate) => {
		const host = namedHost.safeParse(hosts[candidate]);
		return host.success && host.data.hostnames.includes(short ?? "");
	});
	return key ? { [key]: { ts: nowS, data: { cores, load } } } : {};
}

/** The last good file when it can't be read now; empty when there is none. */
function readJson(
	path: string,
	last: Record<string, unknown>,
): Record<string, unknown> {
	try {
		return jsonObject.parse(JSON.parse(readFileSync(path, "utf8")));
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === "ENOENT" ? {} : last;
	}
}

/** Each Mac's load, this one's included; emits `loads` when they change. Asks no Mac itself. */
export class FleetLoadBoard extends EventEmitter {
	private loads: FleetLoad[] = [];
	private loadsJson: Record<string, unknown> = {};
	private hostsJson: Record<string, unknown> = {};
	private timer: NodeJS.Timeout | null = null;

	// The variable is for checks against readings written by hand.
	constructor(
		private readonly loadsPath = process.env.FLEET_LOADS_PATH || LOADS_PATH,
		private readonly hostsPath = HOSTS_PATH,
		private readonly own = () => ({
			name: hostname(),
			load: loadavg(),
			cores: cpus().length,
		}),
	) {
		super();
	}

	current(): FleetLoad[] {
		if (!this.timer) {
			this.timer = setInterval(() => this.scan(), POLL_MS);
			this.timer.unref();
		}
		this.scan();
		return this.loads;
	}

	scan(clock = () => Date.now() / 1000): void {
		this.loadsJson = readJson(this.loadsPath, this.loadsJson);
		this.hostsJson = readJson(this.hostsPath, this.hostsJson);
		const nowS = clock();
		const { name, load, cores } = this.own();
		const loads = readLoads(
			{
				...this.loadsJson,
				...ownReading(this.hostsJson, name, load, cores, nowS),
			},
			this.hostsJson,
			nowS,
		);
		if (JSON.stringify(loads) === JSON.stringify(this.loads)) return;
		this.loads = loads;
		this.emit("loads", loads);
	}
}

export const fleetLoadBoard = new FleetLoadBoard();
