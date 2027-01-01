import type { SessionSettings } from "./readSessionSettings";

interface ThreadSettings {
	model?: string;
	reasoning_effort?: string;
	effort?: string;
	approvals_reviewer?: string;
	active_permission_profile?: { id?: string } | null;
	permission_profile?: { type?: string } | null;
	approval_policy?: string;
}

/** The row of Codex's own `/permissions` list that these settings are. */
function permissionOf({
	active_permission_profile: profile,
	permission_profile: sandbox,
	approval_policy: asks,
	approvals_reviewer: reviewer,
}: ThreadSettings): string | null {
	// Started with its flag for full access, a session names no profile.
	if (!profile && sandbox?.type === "disabled" && asks === "never") {
		return "full";
	}
	if (profile?.id === ":danger-full-access") return "full";
	if (profile?.id === ":read-only") return "read";
	if (profile?.id !== ":workspace") return null;
	return reviewer === "auto_review" ? "auto" : "ask";
}

export function codexSettings(newestFirst: Iterable<string>): SessionSettings {
	let settings: ThreadSettings | null = null;
	let used: number | null = null;
	let size: number | null = null;
	let at = 0;
	for (const line of newestFirst) {
		if (size === null && line.includes('"type":"token_count"')) {
			const { type, info } = JSON.parse(line).payload ?? {};
			if (type !== "token_count") continue;
			used = info?.last_token_usage?.total_tokens ?? null;
			size = info?.model_context_window ?? null;
		}
		if (
			settings === null &&
			(line.includes('"type":"thread_settings_applied"') ||
				line.includes('"type":"turn_context"'))
		) {
			const { type, payload, timestamp } = JSON.parse(line);
			if (type !== "event_msg" && type !== "turn_context") continue;
			const said: ThreadSettings = payload?.thread_settings ?? payload;
			if (!said?.model) continue;
			settings = said;
			at = Date.parse(timestamp);
		}
		if (settings && size !== null) break;
	}
	return {
		model: settings?.model ?? null,
		effort: settings?.reasoning_effort ?? settings?.effort ?? null,
		permission: settings && permissionOf(settings),
		at,
		contextUsed: used,
		contextSize: size,
	};
}
