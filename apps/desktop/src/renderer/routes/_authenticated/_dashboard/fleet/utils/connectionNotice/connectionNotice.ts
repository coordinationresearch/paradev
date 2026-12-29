import type { WorkspaceLink } from "../paneLinks";

export interface ConnectionNotice {
	label: string;
	/** Null when the label already names the Mac, or no other Mac is at fault. */
	hostName: string | null;
	/** Counts up from here. */
	since: number | null;
	/** A clock time to show in place of the count. */
	offlineSince: number | null;
	/** When what's on screen was last current. */
	savedAt: number | null;
	detail: string;
	canRetry: boolean;
	/** That Mac is what's wrong, not this one or the link. */
	isMacOffline: boolean;
}

/** A copy this much older than the outage is worth its age. */
const OLD_COPY_MS = 60_000;

/**
 * Fleet: what the workspace's pill says while its Mac doesn't answer, or null
 * when ParaDev's own words fit. Either the host's connection or a terminal in
 * it may have noticed.
 */
export function connectionNotice({
	hostName,
	thisMacName,
	isInternetDown,
	isHostOffline,
	isHostDown,
	hostDownSince,
	hasConnected,
	link,
}: {
	hostName: string;
	thisMacName: string | null;
	isInternetDown: boolean;
	/** The relay says that Mac isn't connected to it. */
	isHostOffline: boolean;
	/** The host's own connection has been down past its grace. */
	isHostDown: boolean;
	hostDownSince: number | null;
	/** The host's connection was up before, so its outage has a start. */
	hasConnected: boolean;
	link: WorkspaceLink | null;
}): ConnectionNotice | null {
	if (!isHostDown && !link) return null;
	const starts = [isHostDown ? hostDownSince : null, link?.since ?? null];
	const since = Math.min(
		...starts.map((start) => start ?? Number.POSITIVE_INFINITY),
	);
	const base = {
		hostName,
		since: Number.isFinite(since) ? since : null,
		offlineSince: null,
		savedAt:
			link?.savedAt != null && link.savedAt < since - OLD_COPY_MS
				? link.savedAt
				: null,
		canRetry: true,
		isMacOffline: false,
	};
	if (isInternetDown) {
		return {
			...base,
			label: `${thisMacName ?? "This Mac"}'s internet is down`,
			hostName: null,
			detail: `Nothing outside this Mac answers, so the trouble is here and not on ${hostName}.`,
		};
	}
	if (isHostOffline) {
		return {
			...base,
			label: `${hostName} is offline`,
			hostName: null,
			isMacOffline: true,
			// With no earlier connection the count would start when this app did.
			since: null,
			offlineSince: hasConnected ? hostDownSince : null,
			detail:
				"It may be asleep, without internet, or not running Paradev. This connects by itself once it's back.",
		};
	}
	if (!link) return null;
	if (link.phase === "catching-up" && !isHostDown) {
		return {
			...base,
			label: "Catching up…",
			since: null,
			detail: `${hostName} answers. What's on screen is still old, and updates in a moment.`,
			canRetry: false,
		};
	}
	return {
		...base,
		label: link.wasLive ? "Reconnecting…" : "Connecting…",
		detail: link.copies
			? `${hostName} doesn't answer yet. What's on screen may be old, and updates once it does.`
			: `${hostName} doesn't answer yet. This connects by itself once it does.`,
	};
}
