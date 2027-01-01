import { execFile } from "node:child_process";
import { EventEmitter } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { IS_TEST_COPY } from "main/lib/named-install/this-install";
import { z } from "zod";

const POLL_MS = 5_000;
/** `paradev-upkeep` answers within 10 minutes, or later while it installs. The cap is for one that died. */
const ASKED_FOR_S = 1_200;
const DROPPED_FOR_S = 600;

/** A build that waits to be installed, and what became of a click on it. */
export interface FleetRelaunch {
	version: string;
	/** `dropped`: refused, and Fleet deleted the build. */
	state: "pending" | "asked" | "refused" | "dropped";
	/** How many commits it has that this build doesn't, when both builds say. */
	changes?: number;
	/** Why Fleet didn't install it. */
	reason?: string;
}

const buildFile = z.object({
	version: z.string().min(1),
	commit: z.string().nullish(),
	/** The commits in it, merges left out. */
	commits: z.number().nullish(),
});
/** Written into the app by `fleet/build.sh`. */
const OWN_BUILD = "fleet-build.json";
const ownBuildFile = z.object({ commits: z.number() });
/** Fleet's `paradev/upkeep.py` writes both. An answer covers every ask up to its number. */
const askFile = z.object({ n: z.number(), at: z.number() });
const answerFile = buildFile.extend({
	n: z.number(),
	at: z.number(),
	refused: z.string().optional(),
});

export interface FleetRelaunchOptions {
	/** Where Fleet keeps a build: as shipped, then as claimed. */
	stagedDirs?: string[];
	/** The folder of the ask and the answer. */
	askDir?: string;
	/** The folder with the running build's own `fleet-build.json`. */
	resourcesDir?: string;
	ask?: (onEnd: () => void) => void;
}

const STAGED_DIRS = [
	join(homedir(), ".paradev-fleet-staged"),
	join(homedir(), ".paradev-fleet-claimed"),
];
const ASK_DIR = join(homedir(), ".config/fleet/paradev");

/** Fleet installs the build and opens the app again, so this only asks. */
function askFleet(onEnd: () => void): void {
	// A test copy's click would relaunch the installed app.
	if (IS_TEST_COPY) {
		onEnd();
		return;
	}
	execFile(
		join(homedir(), ".local/bin/paradev-upkeep"),
		["relaunch"],
		(error, out) => {
			if (error) console.warn("[fleet-relaunch] not relaunched:", out, error);
			onEnd();
		},
	);
}

function readJson<T>(path: string, schema: z.ZodType<T>): T | null {
	try {
		return schema.parse(JSON.parse(readFileSync(path, "utf8")));
	} catch {
		return null;
	}
}

function readBuild(dir: string): z.infer<typeof buildFile> | null {
	// Mid-swap the claim holds the build that was replaced.
	if (["old.app", "keep.app"].some((name) => existsSync(join(dir, name)))) {
		return null;
	}
	if (!existsSync(join(dir, "app"))) return null;
	return readJson(join(dir, "ready.json"), buildFile);
}

/** The build that waits for a relaunch; emits `relaunch` when it changes. */
export class FleetRelaunchBoard extends EventEmitter {
	private relaunch: FleetRelaunch | null = null;
	private timer: NodeJS.Timeout | null = null;
	private isAsking = false;
	private readonly stagedDirs: string[];
	private readonly askDir: string;
	private readonly ownCommits: number;
	private readonly askFleet: (onEnd: () => void) => void;

	constructor(options: FleetRelaunchOptions = {}) {
		super();
		// The variable is for a check in a test copy: Fleet would install a build put in its own folders.
		const checkDir = process.env.FLEET_RELAUNCH_DIR;
		this.stagedDirs =
			options.stagedDirs ?? (checkDir ? [checkDir] : STAGED_DIRS);
		this.askDir = options.askDir ?? checkDir ?? ASK_DIR;
		this.ownCommits =
			readJson(
				join(options.resourcesDir ?? process.resourcesPath ?? "", OWN_BUILD),
				ownBuildFile,
			)?.commits ?? 0;
		this.askFleet = options.ask ?? askFleet;
	}

	current(): FleetRelaunch | null {
		if (!this.timer) {
			this.timer = setInterval(() => this.scan(), POLL_MS);
			this.timer.unref();
		}
		this.scan();
		return this.relaunch;
	}

	ask(nowS = Date.now() / 1000): void {
		this.scan(nowS);
		const state = this.relaunch?.state;
		if (state !== "pending" && state !== "refused") return;
		this.isAsking = true;
		this.scan(nowS);
		this.askFleet(() => {
			this.isAsking = false;
			this.scan();
		});
	}

	scan(nowS = Date.now() / 1000): void {
		const relaunch = this.read(nowS);
		if (JSON.stringify(relaunch) === JSON.stringify(this.relaunch)) return;
		this.relaunch = relaunch;
		this.emit("relaunch", relaunch);
	}

	private read(nowS: number): FleetRelaunch | null {
		const build = this.stagedDirs.map(readBuild).find((found) => found);
		const ask = readJson(join(this.askDir, "relaunch-ask.json"), askFile);
		const answer = readJson(
			join(this.askDir, "relaunch-answer.json"),
			answerFile,
		);
		if (!build) {
			if (!answer?.refused || nowS - answer.at >= DROPPED_FOR_S) return null;
			const { version, refused } = answer;
			return { version, state: "dropped", reason: refused };
		}

		const { version, commits } = build;
		const newer = commits && this.ownCommits ? commits - this.ownCommits : 0;
		const waiting = { version, ...(newer > 0 && { changes: newer }) };
		const isOpen =
			ask !== null && ask.n > (answer?.n ?? 0) && nowS - ask.at < ASKED_FOR_S;
		if (this.isAsking || isOpen) return { ...waiting, state: "asked" };
		const isAboutThis =
			answer?.version === version &&
			(answer.commit ?? null) === (build.commit ?? null);
		if (answer?.refused && isAboutThis) {
			return { ...waiting, state: "refused", reason: answer.refused };
		}
		return { ...waiting, state: "pending" };
	}
}

export const fleetRelaunchBoard = new FleetRelaunchBoard();
