import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import {
	DropdownMenuItem,
	DropdownMenuSeparator,
} from "@superset/ui/dropdown-menu";
import { useEffect, useState } from "react";
import { useNow } from "renderer/hooks/useNow";
import {
	type FleetPageSession,
	isStaleCopy,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";
import type { FleetPageHistory } from "shared/types/fleet-pages";
import { useStore } from "zustand";

/**
 * A private page's versions, newest first, as menu items that show each. The
 * last one checks again. It comes when this Mac's copy may be behind, and then
 * stays until the menu closes, so the keys never lose their place.
 */
export function FleetPageVersionItems({
	session,
	history,
}: {
	session: FleetPageSession;
	history: FleetPageHistory;
}) {
	const { view, asOf, checkFailed, isChecking } = useStore(session.store);
	const tick = useNow(60_000).getTime();
	const { formatRelativeTime } = useFormat();
	// A version published since the last tick, or by a Mac whose clock is ahead,
	// is never in the future.
	const now = Math.max(tick, Date.now());
	const since = (at: number) => formatRelativeTime(Math.min(at, now), now);
	const ago = asOf === null ? null : since(asOf);

	const isBehind = checkFailed || isStaleCopy(asOf, now);
	const [showsCheck, setShowsCheck] = useState(isBehind);
	const [hasMissed, setHasMissed] = useState(false);
	useEffect(() => {
		if (isBehind) setShowsCheck(true);
	}, [isBehind]);
	const checkAgain = async () => {
		await session.check();
		setHasMissed(isStaleCopy(session.store.getState().asOf, Date.now()));
	};

	const pick = (revision: number) =>
		void session.want({ revision, follows: revision === history.latest });
	const pickQueued = (publish: string) =>
		void session.want({
			publish,
			follows: publish === history.queued.at(-1)?.publish,
		});

	return (
		<>
			{history.queued.toReversed().map(({ publish, queuedAt }) => (
				<DropdownMenuItem
					key={publish}
					className="text-xs"
					aria-current={view?.publish === publish}
					onSelect={() => pickQueued(publish)}
				>
					<Trans>Queued</Trans>
					<span className="ml-auto text-muted-foreground">
						{since(Date.parse(queuedAt))}
					</span>
				</DropdownMenuItem>
			))}
			{history.revisions
				.toReversed()
				.map(({ revision: version, committedAt }) => (
					<DropdownMenuItem
						key={version}
						className="text-xs"
						aria-current={view?.revision === version}
						onSelect={() => pick(version)}
					>
						<Trans>Version {version}</Trans>
						{version === history.latest && (
							<span className="text-primary">
								<Trans>Current</Trans>
							</span>
						)}
						<span className="ml-auto text-muted-foreground">
							{since(Date.parse(committedAt))}
						</span>
					</DropdownMenuItem>
				))}
			{showsCheck && (
				<>
					<DropdownMenuSeparator />
					<DropdownMenuItem
						className="gap-6 text-xs"
						onSelect={(event) => {
							event.preventDefault();
							if (!isChecking) void checkAgain();
						}}
					>
						<Trans>Check again</Trans>
						<span className="ml-auto text-muted-foreground">
							{isChecking ? (
								<Trans>Checking…</Trans>
							) : checkFailed || (hasMissed && isBehind) ? (
								<Trans>Couldn't check</Trans>
							) : ago === null ? (
								<Trans>Not checked yet</Trans>
							) : (
								<Trans>Last checked {ago}</Trans>
							)}
						</span>
					</DropdownMenuItem>
				</>
			)}
		</>
	);
}
