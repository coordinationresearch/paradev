import type { FleetPageHistory, FleetPageView } from "shared/types/fleet-pages";

/**
 * The version on screen and when it was published; no number while it waits for
 * one. Found by its publish, which stays the same once it has its number.
 */
export function shownVersion(
	{ revisions, queued }: Pick<FleetPageHistory, "revisions" | "queued">,
	view: Pick<FleetPageView, "publish"> | null | undefined,
): { version: number | null; at: Date } | null {
	if (!view) return null;
	const isShown = ({ publish }: { publish: string }) =>
		publish === view.publish;
	const numbered = revisions.find(isShown);
	const when = numbered?.committedAt ?? queued.find(isShown)?.queuedAt;
	const at = new Date(when ?? Number.NaN);
	return Number.isNaN(at.getTime())
		? null
		: { version: numbered?.revision ?? null, at };
}
