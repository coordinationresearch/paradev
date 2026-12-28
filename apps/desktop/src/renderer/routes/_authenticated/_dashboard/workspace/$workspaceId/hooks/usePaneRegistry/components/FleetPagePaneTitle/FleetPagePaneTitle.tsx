import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { ChevronDown, Lock } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import { useNow } from "renderer/hooks/useNow";
import { PreviousVersionButton } from "renderer/routes/_authenticated/_dashboard/components/PreviousVersionButton";
import {
	type FleetPageSession,
	fleetPageSessions,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";
import { privatePageTitles } from "renderer/routes/_authenticated/_dashboard/fleet/utils/privatePageTitles";
import { useStore } from "zustand";
import { shownVersion } from "./utils/shownVersion";

interface FleetPagePaneTitleProps {
	workspaceId: string;
	paneId: string;
	page: string;
}

export function FleetPagePaneTitle({
	workspaceId,
	paneId,
	page,
}: FleetPagePaneTitleProps) {
	const session = useStore(fleetPageSessions, (all) => all[paneId]);
	const source = useMemo(
		() => privatePageTitles.of(workspaceId, paneId, page),
		[workspaceId, paneId, page],
	);
	const title = useSyncExternalStore(source.subscribe, source.getSnapshot);
	if (!session) return <PlainTitle title={title} />;
	return (
		<span className="flex min-w-0 items-center">
			<VersionMenu session={session} title={title} />
			<BackToReplaced session={session} />
		</span>
	);
}

/** Laid out as the menu's button is, so nothing moves when the page opens. */
function PlainTitle({ title }: { title: string | undefined }) {
	return (
		<span className="ph-no-capture flex h-5 min-w-0 items-center gap-1 text-xs">
			<Lock className="size-3 shrink-0 text-muted-foreground" />
			<span className="min-w-0 truncate in-data-[tab-bar-header]:sr-only">
				{title ?? <Trans>Private page</Trans>}
			</span>
		</span>
	);
}

function BackToReplaced({ session }: { session: FleetPageSession }) {
	const replaced = useStore(session.store, (state) => {
		const isKept = state.history?.revisions.some(
			({ revision }) => revision === state.replaced,
		);
		return isKept ? state.replaced : null;
	});
	if (replaced === null) return null;
	return (
		<PreviousVersionButton
			version={replaced}
			onBack={() => void session.want({ revision: replaced })}
		/>
	);
}

function VersionMenu({
	session,
	title,
}: {
	session: FleetPageSession;
	title: string | undefined;
}) {
	const history = useStore(session.store, (state) => state.history);
	const view = useStore(session.store, (state) => state.view);
	const tick = useNow(60_000).getTime();
	const { formatCompactRelativeTime, formatRelativeTime } = useFormat();
	if (!history) return <PlainTitle title={title} />;
	const shown = shownVersion(history, view);
	// A version published since the last tick, or by a Mac whose clock is ahead,
	// is never in the future.
	const now = Math.max(tick, Date.now());
	const ago = (at: string) =>
		formatRelativeTime(Math.min(Date.parse(at), now), now);

	const pick = (revision: number) =>
		void session.want({ revision, follows: revision === history.latest });

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					size="xs"
					variant="ghost"
					className="ph-no-capture -ml-1 h-5 min-w-0 shrink gap-1 px-1 font-[inherit] text-xs has-[>svg,>[data-slot=spinning-icon]]:px-1"
				>
					<Lock className="size-3 shrink-0 text-muted-foreground" />
					<span className="min-w-0 truncate in-data-[tab-bar-header]:sr-only">
						{view?.title ?? history.title}
					</span>
					{shown && (
						<span className="shrink-0 font-normal text-muted-foreground tabular-nums">
							{shown.version === null ? (
								<Trans>Queued</Trans>
							) : (
								<Trans>Version {shown.version}</Trans>
							)}
							{" · "}
							{formatCompactRelativeTime(shown.at, now)}
						</span>
					)}
					<ChevronDown className="size-2.5 shrink-0 text-muted-foreground" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="start"
				className="ph-no-capture min-w-56 whitespace-nowrap"
			>
				{history.queued.toReversed().map(({ publish, queuedAt }) => (
					<DropdownMenuItem
						key={publish}
						className="text-xs"
						aria-current={view?.publish === publish}
						onSelect={() => void session.show({ publish })}
					>
						<Trans>Queued</Trans>
						<span className="ml-auto text-muted-foreground">
							{ago(queuedAt)}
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
								{ago(committedAt)}
							</span>
						</DropdownMenuItem>
					))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
