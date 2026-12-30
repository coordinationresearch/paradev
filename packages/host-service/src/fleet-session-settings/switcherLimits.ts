import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { UsageQuotaWindow } from "../trpc/router/usage/types";

/** claude-swap runs each account from a folder of its own, which starts with the account's number. */
const ACCOUNT = /^(.*\/\.claude-swap-backup)\/sessions\/(\d+)-/;
const WINDOWS = [
	{ id: "five_hour", label: "Session (5h)" },
	{ id: "seven_day", label: "Weekly" },
];

/** The plan limits of the account a Claude session runs on, which claude-swap keeps in a file of its own. */
export function switcherLimits(
	transcriptPath: string | null | undefined,
	now = Date.now(),
): UsageQuotaWindow[] | null {
	const [, root, account] = ACCOUNT.exec(transcriptPath ?? "") ?? [];
	if (!root || !account) return null;
	try {
		const { accounts } = JSON.parse(
			readFileSync(join(root, "cache", "usage.json"), "utf8"),
		);
		const last = accounts[account].lastGood;
		const limits = WINDOWS.flatMap(({ id, label }) => {
			const { pct, resets_at } = last[id] ?? {};
			const resetsAt = resets_at ? new Date(resets_at) : null;
			// After its reset the number is of a window that is over.
			const isOver = resetsAt !== null && resetsAt.getTime() <= now;
			return typeof pct === "number" && !isOver
				? [{ id, label, usedPercent: pct, resetsAt }]
				: [];
		});
		return limits.length > 0 ? limits : null;
	} catch {
		return null;
	}
}
