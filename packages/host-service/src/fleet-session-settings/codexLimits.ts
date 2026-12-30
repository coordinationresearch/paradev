import { codexWindowLabel } from "../trpc/router/usage/codexWindowLabel";
import type { UsageQuotaWindow } from "../trpc/router/usage/types";

interface RateLimit {
	used_percent?: number;
	window_minutes?: number;
	resets_at?: number;
}

/** The plan limits that Codex writes in the session's file with each reply. */
export function codexLimits(
	newestFirst: Iterable<string>,
	now = Date.now(),
): UsageQuotaWindow[] | null {
	for (const line of newestFirst) {
		if (!line.includes('"rate_limits":{')) continue;
		const { type, rate_limits: last } = JSON.parse(line).payload ?? {};
		if (type !== "token_count" || !last) continue;
		const limits = ["primary", "secondary"].flatMap((id) => {
			const limit: RateLimit = last[id] ?? {};
			const resetsAt = limit.resets_at
				? new Date(limit.resets_at * 1000)
				: null;
			// After its reset the number is of a window that is over.
			const isOver = resetsAt !== null && resetsAt.getTime() <= now;
			if (typeof limit.used_percent !== "number" || isOver) return [];
			const label = codexWindowLabel(
				limit.window_minutes && limit.window_minutes * 60,
			);
			return [
				{ id, label, usedPercent: Math.round(limit.used_percent), resetsAt },
			];
		});
		return limits.length > 0 ? limits : null;
	}
	return null;
}
