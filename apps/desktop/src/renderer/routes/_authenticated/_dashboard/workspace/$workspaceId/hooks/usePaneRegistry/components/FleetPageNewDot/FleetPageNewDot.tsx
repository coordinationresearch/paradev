import { useLingui } from "@lingui/react/macro";
import { useMemo, useSyncExternalStore } from "react";
import { privatePageTitles } from "renderer/routes/_authenticated/_dashboard/fleet/utils/privatePageTitles";
import {
	seenPages,
	seenRevision,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/seenPages";

/** A blue dot on the tab of a page with a version the user hasn't seen. */
export function FleetPageNewDot({
	workspaceId,
	page,
	revision,
}: {
	workspaceId: string;
	page: string;
	revision: number | undefined;
}) {
	const { t } = useLingui();
	const source = useMemo(
		() => privatePageTitles.listed(workspaceId, page),
		[workspaceId, page],
	);
	const latest = useSyncExternalStore(
		source.subscribe,
		() => source.getSnapshot()?.latest ?? null,
	);
	const seen = seenPages((state) => seenRevision(state.seen, page, revision));
	if (latest === null || seen >= latest) return null;
	return (
		<span
			role="img"
			aria-label={t({ message: "New version" })}
			className="size-1.5 rounded-full bg-blue-500"
		/>
	);
}
