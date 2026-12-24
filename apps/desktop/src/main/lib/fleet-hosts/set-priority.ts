import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { getHostId } from "@superset/shared/host-info";
import { readFleetHosts } from "./fleet-hosts";

const run = promisify(execFile);
/** From the home folder, where ssh's remote shell starts. */
const HOOK = ".claude/hooks/session-stage.py";
const TIMEOUT_MS = 90_000;
const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;

export type FleetPriorityLevel = "urgent" | "high" | "normal";

export interface FleetPriorityRequest {
	workspaceId: string;
	hostId: string;
	level: FleetPriorityLevel;
}

/** The hook's `priority` command here, or over ssh for another Mac. */
export function priorityCommand(
	{ workspaceId, level }: FleetPriorityRequest,
	ssh: string | null,
): [string, string[]] {
	if (!SAFE_ID.test(workspaceId)) throw new Error("Unexpected workspace id");
	const args = ["priority", level, "--workspace", workspaceId, "--json"];
	if (ssh === null) {
		return ["/usr/bin/python3", [join(homedir(), HOOK), ...args]];
	}
	return [
		"/usr/bin/ssh",
		[
			"-o",
			"BatchMode=yes",
			"-o",
			"ConnectTimeout=5",
			"--",
			ssh,
			["/usr/bin/python3", HOOK, ...args].join(" "),
		],
	];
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

export async function setFleetPriority(request: FleetPriorityRequest) {
	let ssh: string | null = null;
	if (request.hostId !== getHostId()) {
		const host = (await readFleetHosts())[request.hostId];
		if (!host?.ssh) throw new Error("That Mac isn't in Fleet's list.");
		ssh = host.ssh;
	}
	const [command, args] = priorityCommand(request, ssh);
	try {
		const { stdout } = await run(command, args, { timeout: TIMEOUT_MS });
		return parsePriorityResult(stdout, request);
	} catch (error) {
		const stderr = (error as { stderr?: string }).stderr?.trim();
		throw stderr ? new Error(stderr.split("\n").at(-1)) : error;
	}
}
