import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type {
	FleetRecovered,
	FleetRecovery,
	FleetRecoveryAnswer,
} from "shared/types/fleet-recovery";
import { z } from "zod";
import { readFleetHosts } from "./fleet-hosts";

const run = promisify(execFile);
const RECOVER = join(homedir(), "Desktop/Agents/away/recover");
/** Fleet's own switch: without it nothing here runs. */
const SWITCH = join(homedir(), ".config/recover/on");
const STATUS_TIMEOUT_MS = 90_000;
/** It asks every Mac whether the old one is off, then picks one. */
const START_TIMEOUT_MS = 10 * 60_000;
const KEEP_READING_MS = 10 * 60_000;
const SAFE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const UNREAD = "Couldn't check for a copy.";

export interface Said {
	stdout: string;
	stderr: string;
	isTimedOut: boolean;
}

const text = z
	.string()
	.nullish()
	.transform((said) => said || null);

const recoveredSchema = z
	.object({
		state: z.enum(["starting", "live", "failed", "returned"]),
		mac: text,
		workspace: text,
		why: text,
	})
	.transform(
		({ state, mac, workspace, why }): FleetRecovered => ({
			// "returned": the old Mac came back since, and its copy was put away.
			state: state === "returned" ? "live" : state,
			mac,
			workspaceId: workspace,
			why,
		}),
	);

const statusSchema = z.object({
	gone_since: z.number().nullable(),
	may_start: z.boolean(),
	why_not: text,
	sessions: z.array(
		z.object({
			workspace: z.string(),
			agent: text,
			copies: z.object({
				conversation: z.number().nullable(),
				files: z.number().nullable(),
			}),
			missing_minutes: z.number().nullable(),
			can: z.enum(["yes", "partly", "no", "unknown"]),
			why: text,
			recovered: recoveredSchema.nullable(),
		}),
	),
});

const startSchema = z.object({
	state: z.enum(["starting", "live", "busy", "refused"]),
	mac: text,
	why: text,
});

function lastJson(output: string): unknown {
	try {
		return JSON.parse(output.trim().split("\n").at(-1) ?? "");
	} catch {
		return null;
	}
}

/** The command's one sentence for having no answer, never a stack trace. */
function onlyLine(stderr: string): string | null {
	const said = stderr.trim();
	return said && !said.includes("\n") && said.endsWith(".") ? said : null;
}

/** Throws why there is no reading, in words the user can read. */
export function parseRecoveryStatus(said: Said, readAt: number): FleetRecovery {
	const parsed = statusSchema.safeParse(lastJson(said.stdout));
	if (said.isTimedOut || !parsed.success) {
		throw new Error((!said.isTimedOut && onlyLine(said.stderr)) || UNREAD);
	}
	const { gone_since, may_start, why_not, sessions } = parsed.data;
	return {
		readAt,
		goneSince: gone_since === null ? null : gone_since * 1000,
		whyNot: may_start ? null : (why_not ?? "Nothing can start now."),
		sessions: Object.fromEntries(
			sessions.map((row) => [
				row.workspace,
				{
					isCodex: row.agent === "codex",
					can: row.can,
					hasCopy: row.copies.conversation !== null,
					hasFiles: row.copies.files !== null,
					missingMinutes: row.missing_minutes,
					why: row.why,
					recovered: row.recovered,
				},
			]),
		),
	};
}

export function parseRecoveryStart(said: Said): FleetRecovered {
	const ended =
		(state: "refused" | "failed") =>
		(why: string): FleetRecovered => ({
			state,
			mac: null,
			workspaceId: null,
			why,
		});
	const refused = ended("refused");
	// It may have begun, so the next reading has the last word.
	const unsure = ended("failed");
	if (said.isTimedOut) {
		return unsure("It took too long to answer. It may still start.");
	}
	const parsed = startSchema.safeParse(lastJson(said.stdout));
	if (!parsed.success) {
		const why = onlyLine(said.stderr);
		return why ? refused(why) : unsure("It didn't say whether it began.");
	}
	const { state, mac, why } = parsed.data;
	if (state === "refused") {
		return { ...refused(why ?? "It didn't say why it refused."), mac };
	}
	return {
		state: state === "live" ? "live" : "starting",
		mac,
		workspaceId: null,
		why: null,
	};
}

interface Press {
	answer: FleetRecovered;
	/** Null while the command runs. */
	endedAt: number | null;
	done: Promise<FleetRecovered>;
}

/**
 * What to show for a session: the claim Fleet reads, unless this app's own
 * press knows more. A reading that began before the press ended may have
 * missed its claim, and no claim keeps the reason for a refusal.
 */
export function mergePress(
	claim: FleetRecovered | null,
	press: Pick<Press, "answer" | "endedAt"> | undefined,
	beganAt: number,
	goneSince: number | null,
): FleetRecovered | null {
	if (!press || claim?.state === "starting" || claim?.state === "live") {
		return claim;
	}
	const { answer, endedAt } = press;
	if (endedAt === null) return answer;
	if (answer.state !== "refused") return beganAt > endedAt ? claim : answer;
	// Its Mac was back since, so the refusal was about an earlier outage.
	if (goneSince !== null && goneSince > endedAt) return claim;
	return answer;
}

/** What the reads and presses of every window share. */
export function createFleetRecovery({
	runRecover,
	isOn,
	macName,
	now = Date.now,
}: {
	runRecover: (args: readonly string[], timeout: number) => Promise<Said>;
	isOn: () => boolean;
	/** A Mac's key in Fleet's list, or null when it has none. */
	macName: (hostId: string) => Promise<string | null>;
	now?: () => number;
}) {
	const readings = new Map<
		string,
		{ reading: FleetRecovery; beganAt: number }
	>();
	const presses = new Map<string, Press>();

	const withPresses = (
		reading: FleetRecovery,
		beganAt: number,
	): FleetRecovery => ({
		...reading,
		sessions: Object.fromEntries(
			Object.entries(reading.sessions).map(([id, session]) => [
				id,
				{
					...session,
					recovered: mergePress(
						session.recovered,
						presses.get(id),
						beganAt,
						reading.goneSince,
					),
				},
			]),
		),
	});

	/** Null when recovery is off here, or Fleet doesn't know the Mac. */
	async function read(hostId: string): Promise<FleetRecoveryAnswer | null> {
		if (!isOn()) return null;
		const mac = await macName(hostId);
		if (!mac) return null;
		const beganAt = now();
		let why: string | null = null;
		try {
			const said = await runRecover(
				["status", "--mac", mac, "--json"],
				STATUS_TIMEOUT_MS,
			);
			const reading = parseRecoveryStatus(said, now());
			// Two windows can read at once, and the older read can end last.
			if (beganAt >= (readings.get(hostId)?.beganAt ?? 0)) {
				readings.set(hostId, { reading, beganAt });
			}
		} catch (error) {
			why = error instanceof Error ? error.message : UNREAD;
		}
		const last = readings.get(hostId);
		return last && now() - last.reading.readAt < KEEP_READING_MS
			? { reading: withPresses(last.reading, last.beganAt), why: null }
			: { reading: null, why: why ?? UNREAD };
	}

	/** Continues a session on another Mac. A second press gets the first one's answer. */
	function start(
		workspaceId: string,
		isPartly: boolean,
	): Promise<FleetRecovered> {
		if (!SAFE.test(workspaceId)) throw new Error("Unexpected workspace");
		const last = presses.get(workspaceId);
		if (last && last.endedAt === null) return last.done;
		const command = async () => {
			if (!isOn()) {
				return parseRecoveryStart({
					stdout: "",
					stderr: "Recovery is off on this Mac.",
					isTimedOut: false,
				});
			}
			return parseRecoveryStart(
				await runRecover(
					[
						"start",
						"--workspace",
						workspaceId,
						"--unfenced",
						...(isPartly ? ["--partly"] : []),
						"--json",
					],
					START_TIMEOUT_MS,
				),
			);
		};
		const done = command().then((answer) => {
			presses.set(workspaceId, { answer, endedAt: now(), done });
			return answer;
		});
		presses.set(workspaceId, {
			answer: { state: "starting", mac: null, workspaceId: null, why: null },
			endedAt: null,
			done,
		});
		return done;
	}

	return { read, start };
}

/** Never rejects: a failed run still says why on its way out. */
async function runRecover(
	args: readonly string[],
	timeout: number,
): Promise<Said> {
	try {
		const { stdout, stderr } = await run(RECOVER, [...args], {
			timeout,
			cwd: homedir(),
			maxBuffer: 16 * 1024 * 1024,
		});
		return { stdout, stderr, isTimedOut: false };
	} catch (error) {
		const failed = error as Partial<Said> & { killed?: boolean };
		return {
			stdout: failed.stdout ?? "",
			stderr: failed.stderr ?? "",
			isTimedOut: failed.killed === true,
		};
	}
}

export const fleetRecovery = createFleetRecovery({
	runRecover,
	isOn: () => existsSync(SWITCH),
	macName: async (hostId) => (await readFleetHosts())[hostId]?.key ?? null,
});
