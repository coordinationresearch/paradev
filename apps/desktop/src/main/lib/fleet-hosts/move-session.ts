import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { promisify } from "node:util";
import { publicEnvPair } from "@superset/shared/public-env";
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
	/** A Mac's key in Fleet's list, the agent to hand the session to, or a project's id. */
	to: string;
	/** `to` is a project on the same Mac. */
	isProject?: boolean;
}

export interface FleetMoved {
	/** The session's new workspace, when the move made one and said so. */
	workspaceId: string | null;
	/** What stayed behind in the old project. */
	left: string | null;
}

/** Starts the move and waits for how it ended. */
export function moveLine({
	workspaceId,
	to,
	isProject = false,
}: FleetMoveRequest): string {
	if (!SAFE.test(workspaceId) || !SAFE.test(to))
		throw new Error("Unexpected workspace or Mac");
	const session = `--workspace ${workspaceId} --json`;
	// wait exits 1 when the session didn't move, and checkMoved reads why.
	// A hand-over to the other agent or project always waits for the turn to end.
	const now = isProject || to === "claude" || to === "codex" ? "" : " --now";
	const target = isProject ? `project ${to}` : to;
	return `${MOVE} ${target} ${session}${now} && { ${MOVE} wait ${session} || true; }`;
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

/** Where the session went; throws the command's own reason when it didn't move. */
export function checkMoved(output: string): FleetMoved {
	let ended: Record<string, unknown> = {};
	try {
		ended = JSON.parse(output.trim().split("\n").at(-1) ?? "") ?? {};
	} catch {}
	if (ended.state === "moved")
		return {
			workspaceId: typeof ended.new === "string" ? ended.new : null,
			left: typeof ended.left === "string" ? ended.left : null,
		};
	throw new Error(
		typeof ended.why === "string"
			? ended.why
			: "That Mac didn't say how it ended.",
	);
}

/** Moves a session to another Mac, agent or project, from the Mac it's on. */
export function moveFleetSession(request: FleetMoveRequest) {
	return runMove(moveLine(request), request.hostId, TIMEOUT_MS);
}

/** Merges a session into another on the same Mac, then closes it. */
export function mergeFleetSession(request: FleetMergeRequest) {
	return runMove(mergeLine(request), request.hostId, MERGE_TIMEOUT_MS);
}

/**
 * The app's environment without its own home, where ParaDev's CLI may not be
 * signed in. The command then uses the Mac's usual home, as it does over ssh.
 */
export function moveEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
	const own = Object.keys(publicEnvPair("HOME_DIR", ""));
	return Object.fromEntries(
		Object.entries(env).filter(([key]) => !own.includes(key)),
	);
}

/** Why the command stopped, in its own words. Hints can follow its line. */
export function moveRefusal(stderr = ""): string {
	const said = stderr.split("\n").findLast((line) => line.startsWith("move: "));
	return (
		said?.slice("move: ".length).trim() ||
		"Lost touch with that Mac. It may still finish there."
	);
}

async function runMove(line: string, hostId: string, timeout: number) {
	const [command, args] = onMac(line, await sshAlias(hostId));
	const { stdout } = await run(command, args, {
		timeout,
		cwd: homedir(),
		env: moveEnv(process.env),
	}).catch((error: { stderr?: string }) => {
		throw new Error(moveRefusal(error.stderr));
	});
	return checkMoved(stdout);
}
