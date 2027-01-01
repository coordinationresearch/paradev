import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, normalize } from "node:path";
import { z } from "zod";

const SCRIPT = join(homedir(), ".local/share/delivery/where.py");
/** The script gives itself 8 s. */
const SCRIPT_MS = 12_000;

const state = z.object({ state: z.enum(["yes", "no", "unknown"]) });
const answerSchema = z.object({
	landed: state.optional(),
	mac: state.optional(),
	phone: state.optional(),
});

/** Where a turn's files are now. A key that isn't there doesn't apply. */
export type TurnWhere = z.infer<typeof answerSchema>;

function run(script: string, input: string): Promise<string> {
	return new Promise((resolve, reject) => {
		const child = execFile(
			"/usr/bin/python3",
			[script],
			{ encoding: "utf8", timeout: SCRIPT_MS },
			(error, stdout) => (error ? reject(error) : resolve(stdout)),
		);
		// It can end before it reads its input. The callback says why.
		child.stdin?.on("error", () => {});
		child.stdin?.end(input);
	});
}

/**
 * Whether a turn's files are on their project's line, in the app on the user's Mac,
 * and in Fleet on the user's iPhone. Fleet's script reads them from git and the
 * installed apps, never from the agent's words, and the phone's card asks the
 * same one. A host without the script says nothing.
 */
export async function turnWhere(
	{ files, cwd, since }: { files: string[]; cwd: string; since: number },
	script = SCRIPT,
): Promise<TurnWhere> {
	if (files.length === 0 || !existsSync(script)) return {};
	const input = JSON.stringify({
		files: files.map((path) =>
			normalize(isAbsolute(path) ? path : join(cwd, path)),
		),
		since: since / 1000,
	});
	try {
		return answerSchema.parse(JSON.parse(await run(script, input)));
	} catch (error) {
		console.error("[fleet] reading where a turn's files are failed", error);
		return { landed: { state: "unknown" } };
	}
}
