import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

/** How Fleet draws a Mac: its name and its SF Symbol. */
export interface FleetHost {
	name: string;
	symbol: string | null;
	/** Its ssh alias, for the commands that run on it. */
	ssh: string | null;
	/** Its name in Fleet's list, which the move command takes. */
	key: string;
	/** Whether a session may move there: the main Mac, a worker that takes them, or a rented one. */
	takes: "daily" | "worker" | "rented" | null;
}

const FLEET_HOSTS_PATH = join(homedir(), ".config/fleet/hosts.json");

const text = (value: unknown): string | null =>
	typeof value === "string" && value !== "" ? value : null;

/** The move command's own rule (away's takes_sessions), which has the last word. */
function takesSessions(entry: Record<string, unknown>): FleetHost["takes"] {
	if (entry.role === "daily") return "daily";
	if (entry.role !== "worker" || entry.spare) return null;
	if (entry.rented) return entry.rented_projects === true ? "rented" : null;
	return entry.sessions !== false ? "worker" : null;
}

/** Fleet's Mac list by ParaDev host id; an entry without an id is left out. */
export function parseFleetHosts(json: string): Record<string, FleetHost> {
	const hosts: Record<string, FleetHost> = {};
	const list: unknown = JSON.parse(json);
	if (typeof list !== "object" || list === null) return hosts;
	for (const [key, value] of Object.entries(list)) {
		if (typeof value !== "object" || value === null) continue;
		const entry = value as Record<string, unknown>;
		const hostId = text(entry.host_id);
		if (!hostId) continue;
		hosts[hostId] = {
			name: text(entry.shown) ?? text(entry.label) ?? text(entry.name) ?? key,
			symbol: text(entry.symbol),
			ssh: text(entry.ssh),
			key,
			takes: takesSessions(entry),
		};
	}
	return hosts;
}

/** Empty when Fleet isn't installed or its list can't be read. */
export async function readFleetHosts(
	path = FLEET_HOSTS_PATH,
): Promise<Record<string, FleetHost>> {
	try {
		return parseFleetHosts(await readFile(path, "utf8"));
	} catch {
		return {};
	}
}
