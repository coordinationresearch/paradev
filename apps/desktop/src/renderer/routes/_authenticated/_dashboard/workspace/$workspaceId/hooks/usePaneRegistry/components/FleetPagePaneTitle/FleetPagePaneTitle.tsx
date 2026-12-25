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
import {
	type FleetPageSession,
	fleetPageSessions,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";
import { privatePageTitles } from "renderer/routes/_authenticated/_dashboard/fleet/utils/privatePageTitles";
import { useStore } from "zustand";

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
	return <VersionMenu session={session} title={title} />;
}

/** Laid out as the menu's button is, so nothing moves when the page opens. */
function PlainTitle({ title }: { title: string | undefined }) {
	return (
		<span className="ph-no-capture flex h-5 min-w-0 items-center gap-1 text-xs">
			<Lock className="size-3 shrink-0 text-muted-foreground" />
			<span className="min-w-0 truncate">
				{title ?? <Trans>Private page</Trans>}
			</span>
		</span>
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
	const now = useNow(60_000);
	const { formatRelativeTime } = useFormat();
	if (!history) return <PlainTitle title={title} />;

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
					<span className="min-w-0 truncate">
						{view?.title ?? history.title}
					</span>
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
							{formatRelativeTime(new Date(queuedAt), now)}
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
								{formatRelativeTime(new Date(committedAt), now)}
							</span>
						</DropdownMenuItem>
					))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
