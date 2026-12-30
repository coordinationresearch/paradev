import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { DropdownMenuItem } from "@superset/ui/dropdown-menu";
import { useNow } from "renderer/hooks/useNow";
import type { FleetPageSession } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";
import type { FleetPageHistory } from "shared/types/fleet-pages";
import { useStore } from "zustand";

/** A private page's versions, newest first, as menu items that show each. */
export function FleetPageVersionItems({
	session,
	history,
}: {
	session: FleetPageSession;
	history: FleetPageHistory;
}) {
	const view = useStore(session.store, (state) => state.view);
	const tick = useNow(60_000).getTime();
	const { formatRelativeTime } = useFormat();
	// A version published since the last tick, or by a Mac whose clock is ahead,
	// is never in the future.
	const now = Math.max(tick, Date.now());
	const ago = (at: string) =>
		formatRelativeTime(Math.min(Date.parse(at), now), now);

	const pick = (revision: number) =>
		void session.want({ revision, follows: revision === history.latest });

	return (
		<>
			{history.queued.toReversed().map(({ publish, queuedAt }) => (
				<DropdownMenuItem
					key={publish}
					className="text-xs"
					aria-current={view?.publish === publish}
					onSelect={() => void session.show({ publish })}
				>
					<Trans>Queued</Trans>
					<span className="ml-auto text-muted-foreground">{ago(queuedAt)}</span>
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
							{ago(committedAt)}
						</span>
					</DropdownMenuItem>
				))}
		</>
	);
}
