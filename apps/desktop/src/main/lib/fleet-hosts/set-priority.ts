import { setTimeout as sleep } from "node:timers/promises";
import { readFleetHosts } from "./fleet-hosts";
import { REPLACED, runHookNewest } from "./run-hook";

const TIMEOUT_MS = 90_000;
const KEEP_TRYING_MS = 5 * 60_000;
const PAUSES_MS = [2_000, 5_000, 10_000, 20_000];
/** ssh's own exit code: the connection failed, not the hook. */
const SSH_FAILED = 255;
/** ssh failures that another try can't change. */
const REFUSED_KEY = /Permission denied|Host key verification failed/;
const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;

export type FleetPriorityLevel = "urgent" | "high" | "normal";

export interface FleetPriorityRequest {
	workspaceId: string;
	hostId: string;
	level: FleetPriorityLevel;
}

export function priorityArgs({
	workspaceId,
	level,
}: FleetPriorityRequest): string[] {
	if (!SAFE_ID.test(workspaceId)) throw new Error("Unexpected workspace id");
	return ["priority", level, "--workspace", workspaceId, "--json"];
}

/**
 * The name and folder the hook wrote. Anything but its one JSON line for this
 * workspace and level is a failure: an older hook exits 0 having done nothing.
 */
export function parsePriorityResult(
	output: string,
	{ workspaceId, level }: FleetPriorityRequest,
): { name: string; tags: string[] } {
	let line: Record<string, unknown> = {};
	try {
		line = JSON.parse(output) ?? {};
	} catch {}
	const set = line.priority ?? "normal";
	if (line.ws !== workspaceId || set !== level || typeof line.name !== "string")
		throw new Error("That Mac's stage hook didn't confirm the change.");
	return {
		name: line.name,
		tags: typeof line.tags === "string" && line.tags ? [line.tags] : [],
	};
}

interface RunError {
	code?: number | string | null;
	killed?: boolean;
	stderr?: string;
}

const isRefused = ({ code, stderr }: RunError) =>
	code === SSH_FAILED && REFUSED_KEY.test(stderr ?? "");

/** The Mac never confirmed, so the change is sent again: it can't run twice. */
export function isUnconfirmed(error: unknown): boolean {
	const failed = error as RunError;
	return (
		(failed.killed === true || failed.code === SSH_FAILED) && !isRefused(failed)
	);
}

const pause = (ms: number, signal: AbortSignal) =>
	sleep(ms, undefined, { signal }).catch(() => {});

/**
 * Tries again until the Mac confirms, for five minutes in all. `attempt` gets
 * the time it may take. Null when a newer change stopped this one: a try
 * under way ends by itself, and its answer no longer counts.
 */
export async function untilConfirmed<T>(
	attempt: (timeout: number) => Promise<T>,
	signal: AbortSignal,
	{ now = Date.now, wait = pause } = {},
): Promise<T | null> {
	const end = now() + KEEP_TRYING_MS;
	for (let tries = 0; ; tries++) {
		try {
			const answer = await attempt(Math.min(TIMEOUT_MS, end - now()));
			return signal.aborted ? null : answer;
		} catch (error) {
			if (signal.aborted) return null;
			if (!isUnconfirmed(error)) throw error;
			const next = PAUSES_MS[Math.min(tries, PAUSES_MS.length - 1)] ?? 0;
			if (now() + next >= end) throw error;
			await wait(next, signal);
			if (signal.aborted) return null;
		}
	}
}

/** What the toast says, never ssh's own words. */
export function priorityFailure(error: unknown, mac: string): Error {
	if (isRefused(error as RunError)) {
		return new Error(`This Mac couldn't sign in to ${mac} over ssh.`);
	}
	if (isUnconfirmed(error)) {
		return new Error(
			`${mac} didn't answer for 5 minutes. Check this Mac's internet, then try again.`,
		);
	}
	const last = (error as RunError).stderr?.trim().split("\n").at(-1);
	if (last) return new Error(last);
	return error instanceof Error ? error : new Error(String(error));
}

/** The change being sent for each workspace, from any window. */
const sending = new Map<string, AbortController>();
let lastStamp = 0;

/** Null when a newer change replaced this one. */
export async function setFleetPriority(request: FleetPriorityRequest) {
	const { workspaceId, hostId } = request;
	const args = priorityArgs(request);
	// When it was pressed, and never the same twice. Each retry keeps it.
	const stamp = Math.max(Date.now(), lastStamp + 1);
	lastStamp = stamp;
	sending.get(workspaceId)?.abort();
	const controller = new AbortController();
	sending.set(workspaceId, controller);
	try {
		const output = await untilConfirmed(
			(timeout) => runHookNewest(hostId, args, workspaceId, stamp, timeout),
			controller.signal,
		);
		if (output === null || output.trim() === REPLACED) return null;
		return parsePriorityResult(output, request);
	} catch (error) {
		const mac = (await readFleetHosts())[hostId]?.name ?? "That Mac";
		throw priorityFailure(error, mac);
	} finally {
		if (sending.get(workspaceId) === controller) sending.delete(workspaceId);
	}
}
