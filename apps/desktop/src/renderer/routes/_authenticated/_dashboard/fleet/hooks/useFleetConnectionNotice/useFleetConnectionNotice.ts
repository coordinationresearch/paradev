import { useFormat } from "@superset/i18n/react";
import { useNow } from "@superset/ui/hooks/use-now";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { connectionNotice } from "../../utils/connectionNotice";
import { useMacAnswering } from "../../utils/macLoads";
import { useFleetHost } from "../useFleetHost";
import { useInternetDown } from "../useInternetDown";
import { useShownLink } from "../useShownLink";

const REDRAW_MS = 30_000;
const MINUTE_MS = 60_000;

/** What the workspace's pill says for its terminals and its Mac, or null. */
export function useFleetConnectionNotice({
	workspaceId,
	hostId,
	hostUrl,
	hostName,
	isSandbox,
	isHostDown,
	isHostOffline,
	hostDownSince,
	hasConnected,
}: {
	workspaceId: string;
	hostId: string;
	hostUrl: string;
	hostName: string;
	isSandbox: boolean;
	isHostDown: boolean;
	isHostOffline: boolean;
	hostDownSince: number | null;
	hasConnected: boolean;
}) {
	const { formatAge, formatRelativeTime } = useFormat();
	const { machineId } = useLocalHostService();
	const thisMac = useFleetHost(machineId ?? "");
	const mac = useFleetHost(hostId);
	const isMacAnswering = useMacAnswering(hostId);
	const { link, shown } = useShownLink(workspaceId);
	const isRemote = !isSandbox && hostId !== machineId;
	const { isInternetDown, askAgain } = useInternetDown(
		hostUrl,
		isRemote && (hostDownSince !== null || link !== null),
	);
	const now = useNow(REDRAW_MS).getTime();
	const notice = connectionNotice({
		hostName: mac?.name ?? hostName,
		thisMacName: thisMac?.name ?? null,
		isInternetDown,
		isHostOffline: isRemote && isHostOffline,
		isMacAnswering,
		isHostDown,
		hostDownSince,
		hasConnected,
		link: shown,
	});
	if (!notice) return null;
	const { offlineSince, savedAt } = notice;
	const note = [
		offlineSince !== null &&
			now - offlineSince >= MINUTE_MS &&
			`for ${formatAge(offlineSince, now)}`,
		savedAt !== null &&
			`screen from ${formatRelativeTime(savedAt, now, { numeric: "always", style: "short" })}`,
	]
		.filter(Boolean)
		.join(" · ");
	return {
		...notice,
		since: offlineSince === null ? notice.since : null,
		note: note || null,
		askAgain,
	};
}
