import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { getHostId } from "@superset/shared/host-info";
import {
	SUPERSET_CLIENT_MACHINE_QUERY_PARAM,
	SUPERSET_RELAYED_HEADER,
	SUPERSET_RELAYED_QUERY_PARAM,
	SUPERSET_USER_ID_HEADER,
} from "@superset/shared/host-routing";
import type { Context, MiddlewareHandler } from "hono";
import superjson from "superjson";
import {
	createRelayedCallLog,
	type RelayedCallLog,
} from "./relayed-call-log.ts";

const REFUSAL = "The rented Mac can't reach this Mac.";

/** Only the `terminal` field of a refused call reads this; an allowed call logs each terminal it starts. */
const TERMINAL_PROCEDURES = new Set([
	"agents.run",
	"teleport.importTerminalSession",
	"terminal.createSession",
	"terminal.launchSession",
	"terminalAgents.restartAccountSessions",
	"terminalAgents.resume",
	"workspaces.create",
	"workspaces.createEnqueued",
	"workspaces.createLocal",
	"workspaces.createLocalEnqueued",
]);

export interface FleetRelayedCallsOptions {
	hostsPath?: string;
	log?: RelayedCallLog;
	hostId?: string;
}

interface RelayedCall {
	user: string;
	machine: string | null;
	route: string;
}

const allowedCall = new AsyncLocalStorage<{ logTerminal: () => void }>();

/** Logs the terminal that just started when a relayed call asked for it. */
export function noteRelayedTerminalCreate(): void {
	allowedCall.getStore()?.logTerminal();
}

function parseRentedIds(json: string): Set<string> {
	const hosts: unknown = JSON.parse(json);
	if (typeof hosts !== "object" || hosts === null || Array.isArray(hosts)) {
		throw new Error("not a list of Macs");
	}
	const ids = new Set<string>();
	for (const host of Object.values(hosts)) {
		if (host?.rented === true && typeof host.host_id === "string") {
			ids.add(host.host_id.trim().toLowerCase());
		}
	}
	return ids;
}

/** Keeps the last good list while the file can't be read, and refuses nothing before the first one. */
function createRentedIdsReader(path: string): () => Set<string> {
	let ids = new Set<string>();
	let version = "";
	let unreadable = false;
	return () => {
		try {
			const { ino, mtimeMs, size } = statSync(path);
			const current = `${ino}:${mtimeMs}:${size}`;
			if (current !== version) {
				ids = parseRentedIds(readFileSync(path, "utf8"));
				version = current;
			}
			unreadable = false;
		} catch (error) {
			if (!unreadable) {
				console.warn(
					`[fleet] rented Macs unknown, using the last known list (${ids.size}): ${path}:`,
					error instanceof Error ? error.message : error,
				);
			}
			unreadable = true;
		}
		return ids;
	};
}

function readRelayedCall(c: Context): RelayedCall | null {
	const relayed =
		c.req.header(SUPERSET_RELAYED_HEADER) !== undefined ||
		c.req.query(SUPERSET_RELAYED_QUERY_PARAM) === "1";
	if (!relayed) return null;
	const machine =
		c.req.header("x-superset-client-machine-id") ??
		c.req.query(SUPERSET_CLIENT_MACHINE_QUERY_PARAM);
	return {
		// The relay names no user on a WebSocket.
		user: c.req.header(SUPERSET_USER_ID_HEADER)?.trim() || "unknown",
		machine: machine?.trim().toLowerCase() || null,
		// The path only: a query can hold a token.
		route: c.req.path,
	};
}

function asksForTerminal(c: Context): boolean {
	const path = c.req.path;
	if (path === "/terminal/sessions") return c.req.method === "POST";
	if (path.startsWith("/terminal/")) return c.req.query("create") === "1";
	if (!path.startsWith("/trpc/")) return false;
	return path
		.slice("/trpc/".length)
		.replaceAll(/%2c/gi, ",")
		.split(",")
		.some((procedure) => TERMINAL_PROCEDURES.has(procedure));
}

function refuse(c: Context): Response {
	const shape = {
		message: REFUSAL,
		code: -32003,
		data: { code: "FORBIDDEN", httpStatus: 403 },
	};
	if (c.req.path.startsWith("/trpc/")) {
		return c.json({ error: superjson.serialize(shape) }, 403);
	}
	if (c.req.path.startsWith("/chat-v3/trpc/")) {
		return c.json({ error: shape }, 403);
	}
	return c.json({ error: REFUSAL }, 403);
}

/**
 * Refuses every relayed call from a Mac that Fleet's list marks as rented, unless this Mac is rented too.
 * The caller names its own machine, so this stops a mistake and not a forged id.
 */
export function guardRelayedCalls({
	hostsPath = join(homedir(), ".config/fleet/hosts.json"),
	log = createRelayedCallLog(
		join(homedir(), "Library/Logs/paradev-fleet/relayed-calls.jsonl"),
	),
	hostId,
}: FleetRelayedCallsOptions = {}): MiddlewareHandler {
	const readRentedIds = createRentedIdsReader(hostsPath);
	return async (c, next) => {
		const call = readRelayedCall(c);
		if (!call) return next();
		const rented = readRentedIds();
		if (
			call.machine !== null &&
			rented.has(call.machine) &&
			!rented.has(hostId ?? getHostId())
		) {
			log.write({ ...call, outcome: "refused", terminal: asksForTerminal(c) });
			return refuse(c);
		}
		return allowedCall.run(
			{
				logTerminal: () =>
					log.write({ ...call, outcome: "allowed", terminal: true }),
			},
			next,
		);
	};
}
