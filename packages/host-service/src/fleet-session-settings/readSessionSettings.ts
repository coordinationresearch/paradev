import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { locateHarnessSessionFile } from "../terminal-agents/harness-sessions/transcript";
import type {
	HarnessEnv,
	HarnessSessionRef,
} from "../terminal-agents/harness-sessions/types";
import type { UsageQuotaWindow } from "../trpc/router/usage/types";
import { claudeSettings } from "./claudeSettings";
import { codexLimits } from "./codexLimits";
import { codexSettings } from "./codexSettings";
import { linesFromEnd } from "./linesFromEnd";
import { switcherLimits } from "./switcherLimits";

/** What a session runs with, as its own file last said. Null is what the file doesn't say. */
export interface SessionSettings {
	/** The agent's id for it, such as "claude-opus-5-6". */
	model: string | null;
	effort: string | null;
	/** The agent's own name for it. */
	permission: string | null;
	/** When the file last named the model or the effort. */
	at: number;
	contextUsed: number | null;
	contextSize: number | null;
}

/** An account billed by use has no limits to find, and the menu reads the file every 2 s. */
const LIMITS_BYTES = 512 * 1024;

/** Where the user set Claude to compact, which is the end of the window the user can use. */
function compactWindow(env: HarnessEnv): number | null {
	const home = env?.CLAUDE_CONFIG_DIR?.trim() || join(homedir(), ".claude");
	try {
		const { autoCompactWindow, autoCompactEnabled } = JSON.parse(
			readFileSync(join(home, "settings.json"), "utf8"),
		);
		return autoCompactEnabled !== false && autoCompactWindow > 0
			? autoCompactWindow
			: null;
	} catch {
		return null;
	}
}

/** Runs on a worker thread. Null when the agent keeps no file, or hasn't written one. */
export function readSessionSettings(ref: HarnessSessionRef):
	| (SessionSettings & {
			/** The limits of an account ParaDev has no login for. */
			limits: UsageQuotaWindow[] | null;
	  })
	| null {
	if (ref.agentId !== "claude" && ref.agentId !== "codex") return null;
	const path = locateHarnessSessionFile(ref);
	if (!path) return null;
	const lines = linesFromEnd(path);
	return ref.agentId === "claude"
		? {
				...claudeSettings(lines, compactWindow(ref.env)),
				limits: switcherLimits(ref.reportedPath),
			}
		: {
				...codexSettings(lines),
				limits: codexLimits(linesFromEnd(path, { mostBytes: LIMITS_BYTES })),
			};
}
