import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { promisify } from "node:util";
import { onMac, sshAlias } from "./run-hook";

const run = promisify(execFile);
/** Fleet's move command, from the home folder. */
const MOVE = "Desktop/Agents/away/move";
/** A move waits its turn behind another one, then copies the session over. */
const TIMEOUT_MS = 30 * 60_000;
/** A merge waits for both sessions' turns, then for the other one's agent. */
const MERGE_TIMEOUT_MS = 150 * 60_000;
const SAFE = /^[A-Za-z0-9_-]{1,80}$/;

export interface FleetMoveRequest {
	workspaceId: string;
	/** The Mac the session is on. */
	hostId: string;
	/** A Mac's key in Fleet's list, or the agent to hand the session to. */
	to: string;
}

/** Starts the move and waits for how it ended. */
export function moveLine({ workspaceId, to }: FleetMoveRequest): string {
	if (!SAFE.test(workspaceId) || !SAFE.test(to))
		throw new Error("Unexpected workspace or Mac");
	const session = `--workspace ${workspaceId} --json`;
	// wait exits 1 when the session didn't move, and checkMoved reads why.
	// A hand-over to the other agent always waits for the turn to end.
	const now = to === "claude" || to === "codex" ? "" : " --now";
	return `${MOVE} ${to} ${session}${now} && { ${MOVE} wait ${session} || true; }`;
}

export interface FleetMergeRequest {
	workspaceId: string;
	/** The Mac both sessions are on. */
	hostId: string;
	/** The workspace that takes the work. */
	into: string;
}

/** Starts the merge and waits for how it ended. */
export function mergeLine({ workspaceId, into }: FleetMergeRequest): string {
	if (!SAFE.test(workspaceId) || !SAFE.test(into))
		throw new Error("Unexpected workspace");
	const session = `--workspace ${workspaceId} --json`;
	return `${MOVE} into ${into} ${session} && { ${MOVE} wait ${session} || true; }`;
}

/** Throws the command's own reason when the session didn't move. */
export function checkMoved(output: string): void {
	let ended: Record<string, unknown> = {};
	try {
		ended = JSON.parse(output.trim().split("\n").at(-1) ?? "") ?? {};
	} catch {}
	if (ended.state === "moved") return;
	throw new Error(
		typeof ended.why === "string"
			? ended.why
			: "That Mac didn't say how it ended.",
	);
}

/** Moves a session to another Mac or agent, from the Mac it's on. */
export function moveFleetSession(request: FleetMoveRequest) {
	return runMove(moveLine(request), request.hostId, TIMEOUT_MS);
}

/** Merges a session into another on the same Mac, then closes it. */
export function mergeFleetSession(request: FleetMergeRequest) {
	return runMove(mergeLine(request), request.hostId, MERGE_TIMEOUT_MS);
}

async function runMove(line: string, hostId: string, timeout: number) {
	const [command, args] = onMac(line, await sshAlias(hostId));
	const { stdout } = await run(command, args, {
		timeout,
		cwd: homedir(),
	}).catch((error: { stderr?: string; code?: unknown }) => {
		const said = error.stderr?.trim().split("\n").at(-1);
		throw new Error(
			said?.startsWith("move: ")
				? said.slice("move: ".length)
				: "Lost touch with that Mac. It may still finish there.",
		);
	});
	checkMoved(stdout);
}
