import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { ChevronDown } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import { useNow } from "renderer/hooks/useNow";
import { fleetPageSessions } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";
import {
	closePaneMenu,
	useOpenPaneMenu,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/openPaneMenu";
import { privatePageTitles } from "renderer/routes/_authenticated/_dashboard/fleet/utils/privatePageTitles";
import { useStore } from "zustand";
import { FleetPageVersionItems } from "../FleetPagePaneTitle/components/FleetPageVersionItems";
import { shownVersion } from "../FleetPagePaneTitle/utils/shownVersion";
import { newerOf } from "./utils/newerOf";

interface FleetPageTabDetailProps {
	workspaceId: string;
	paneId: string;
	page: string;
	isActive: boolean;
}

/**
 * How old a private page is, after its tab's name.
 * The open tab adds
 * its version, and a click on that tab lists the others.
 */
export function FleetPageTabDetail({
	workspaceId,
	paneId,
	page,
	isActive,
}: FleetPageTabDetailProps) {
	const { formatAge } = useFormat();
	const tick = useNow(60_000).getTime();
	const source = useMemo(
		() => privatePageTitles.listed(workspaceId, page),
		[workspaceId, page],
	);
	const listed = useSyncExternalStore(source.subscribe, source.getSnapshot);
	const session = useStore(fleetPageSessions, (all) => all[paneId]);
	const history = useSyncExternalStore(
		session?.store.subscribe ?? NEVER_CHANGES,
		() => session?.store.getState().history ?? null,
	);
	const view = useSyncExternalStore(
		session?.store.subscribe ?? NEVER_CHANGES,
		() => session?.store.getState().view ?? null,
	);
	const isMenuOpen = useOpenPaneMenu((menu) => menu.paneId === paneId);

	const shown = history && isActive ? shownVersion(history, view) : null;
	const newest = newerOf(history, listed);
	const updatedAt = newest?.updatedAt ? new Date(newest.updatedAt) : null;
	const at = shown?.at ?? updatedAt;
	if (!at || Number.isNaN(at.getTime())) return null;
	const now = Math.max(tick, Date.now());
	const age = formatAge(Math.min(at.getTime(), now), now);
	const version = shown ? shown.version : (newest?.latest ?? null);

	if (!isActive) {
		return (
			<span className="ml-1.5 shrink-0 text-muted-foreground tabular-nums">
				{age}
			</span>
		);
	}
	return (
		<>
			<span className="ml-1.5 shrink-0 text-muted-foreground tabular-nums">
				{version === null ? <Trans>Queued</Trans> : <Trans>v{version}</Trans>}
				{" · "}
				{age}
			</span>
			{session && history && (
				<DropdownMenu
					open={isMenuOpen}
					onOpenChange={(isOpen) => {
						if (!isOpen) closePaneMenu();
					}}
				>
					<DropdownMenuTrigger asChild>
						<span className="pointer-events-none ml-0.5 flex shrink-0 items-center">
							<ChevronDown className="size-3 text-muted-foreground" />
						</span>
					</DropdownMenuTrigger>
					<DropdownMenuContent
						align="end"
						sideOffset={8}
						className="ph-no-capture min-w-56 whitespace-nowrap"
						onClick={(event) => event.stopPropagation()}
						onCloseAutoFocus={(event) => event.preventDefault()}
					>
						<FleetPageVersionItems session={session} history={history} />
					</DropdownMenuContent>
				</DropdownMenu>
			)}
		</>
	);
}

const NEVER_CHANGES = () => () => {};
