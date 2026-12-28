import { useEffect, useState, useSyncExternalStore } from "react";
import { paneLinks, type WorkspaceLink } from "../../utils/paneLinks";

/** A drop shorter than this shows nothing. */
const WAITING_SHOWS_AFTER_MS = 2_000;
/** Every pane that opens catches up, for up to 3 s. Only a slow one shows. */
const CATCHING_UP_SHOWS_AFTER_MS = 6_000;

export function linkDelayMs(
	{ phase, since }: Pick<WorkspaceLink, "phase" | "since">,
	now: number,
): number {
	const after =
		phase === "waiting" ? WAITING_SHOWS_AFTER_MS : CATCHING_UP_SHOWS_AFTER_MS;
	return Math.max(0, since + after - now);
}

/**
 * The link the workspace's terminals report: `link` at once, and `shown` when it
 * has lasted. Once shown it stays through catching up, until all are live.
 */
export function useShownLink(workspaceId: string): {
	link: WorkspaceLink | null;
	shown: WorkspaceLink | null;
} {
	const link = useSyncExternalStore(paneLinks.subscribe, () =>
		paneLinks.of(workspaceId),
	);
	const [isShown, setIsShown] = useState(false);
	const hasLink = link !== null;
	useEffect(() => {
		if (!hasLink) setIsShown(false);
	}, [hasLink]);
	useEffect(() => {
		if (!link || isShown) return;
		const timer = setTimeout(
			() => setIsShown(true),
			linkDelayMs(link, Date.now()),
		);
		return () => clearTimeout(timer);
	}, [link, isShown]);
	return { link, shown: isShown ? link : null };
}
