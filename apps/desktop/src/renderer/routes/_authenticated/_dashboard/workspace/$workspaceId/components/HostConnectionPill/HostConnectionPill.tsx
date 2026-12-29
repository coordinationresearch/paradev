import { useLingui } from "@lingui/react/macro";
import { i18n } from "@superset/i18n";
import {
	reconnectEventBusIfDown,
	useWorkspaceHostUrl,
} from "@superset/workspace-client";
import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useKnownHosts } from "renderer/hooks/known-hosts/useKnownHosts";
import { useDelayElapsed } from "renderer/hooks/useDelayElapsed";
import { getHostEventBus } from "renderer/lib/host-event-bus";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import { FleetMacIcon } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetMacIcon";
import { FleetRecoverPill } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetRecoverPill";
import { useFleetConnectionNotice } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetConnectionNotice";
import { useFleetHost } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetHost";
import { useFleetRecovery } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetRecovery";
import { useMacGone } from "renderer/routes/_authenticated/_dashboard/fleet/utils/goneMacs";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { useSandboxAccess } from "renderer/routes/_authenticated/providers/SandboxAccessProvider";
import { onHostReconnect } from "../../../../utils/onHostReconnect";
import { useHostReachability } from "../../../hooks/useHostReachability";
import { useWorkspace } from "../../../providers/WorkspaceProvider";
import { LOCAL_HOST_SERVICE_DETAIL } from "../../../providers/WorkspaceProvider/utils/localHostServiceDetail";
import { useChatSessionChecksFailing } from "../../hooks/usePaneRegistry/components/ChatPane/components/AcpChatPane/hooks/useChatSessionLiveness";
import { ConnectionPill } from "./components/ConnectionPill";
import "./gone-veil.css";

/** Longer than the 2s liveness retry, so one failed check on a waking box shows nothing. */
const CHECK_FAILURE_GRACE_MS = 5_000;

/** The open workspace's host connection, shown only while it is not answering. */
export function HostConnectionPill() {
	const { t } = useLingui();
	const { workspace } = useWorkspace();
	const hostUrl = useWorkspaceHostUrl();
	const { machineId, hostServiceStatus } = useLocalHostService();
	const {
		isDegraded,
		isAccessDenied,
		isHostOffline,
		isReconnecting,
		hasConnected,
		downSince,
		detail: reachabilityDetail,
		retry,
	} = useHostReachability(hostUrl);
	useEffect(
		() =>
			onHostReconnect(
				[{ workspaceId: workspace.id, hostUrl }],
				getHostEventBus,
				() => terminalRuntimeRegistry.resumeHost(hostUrl),
			),
		[workspace.id, hostUrl],
	);
	const onRetry = () => {
		retry();
		terminalRuntimeRegistry.resumeHost(hostUrl);
	};
	const { failing: checksFailingNow, retry: retryChecks } =
		useChatSessionChecksFailing(hostUrl);
	const checksFailing = useDelayElapsed(
		checksFailingNow,
		CHECK_FAILURE_GRACE_MS,
	);
	const { hosts: hostRows } = useKnownHosts();
	const {
		targets: sandboxes,
		usageRefusal,
		wakeOpenWorkspace,
	} = useSandboxAccess();
	const isSandbox = sandboxes.some(
		(sandbox) => sandbox.workspaceId === workspace.hostId,
	);
	const isLocalRestartInFlight =
		workspace.hostId === machineId && hostServiceStatus === "starting";
	const isCheckFailing =
		checksFailing && !isDegraded && !isAccessDenied && !isLocalRestartInFlight;
	const hostRow = hostRows.find(
		(host) =>
			host.organizationId === workspace.organizationId &&
			host.machineId === workspace.hostId,
	);
	const hostName = isSandbox
		? t({ message: "Cloud workspace" })
		: (hostRow?.name ??
			(workspace.hostId === machineId
				? t({ message: "This device" })
				: t({ message: "Unknown host" })));
	const detail = isLocalRestartInFlight
		? i18n._(LOCAL_HOST_SERVICE_DETAIL.starting)
		: isCheckFailing
			? workspace.hostId === machineId
				? t({
						message:
							"Try again, or restart the host service from the Paradev tray menu.",
					})
				: t({
						message: "Please try again, or restart Paradev on that device.",
					})
			: reachabilityDetail;
	const isDialing =
		!isAccessDenied &&
		(isReconnecting || isLocalRestartInFlight || isCheckFailing);
	const label = isCheckFailing
		? t({ message: "Can't reach the host" })
		: isAccessDenied
			? t({ message: "Access denied" })
			: isLocalRestartInFlight
				? t({ message: "Restarting…" })
				: !isReconnecting
					? t({ message: "Disconnected" })
					: hasConnected
						? t({ message: "Reconnecting…" })
						: t({ message: "Connecting…" });

	// Fleet: a terminal can lose its Mac long before the host's own link does.
	const fleet = useFleetConnectionNotice({
		workspaceId: workspace.id,
		hostId: workspace.hostId,
		hostUrl,
		hostName,
		isSandbox,
		isHostDown: isDegraded,
		isHostOffline,
		hostDownSince: downSince,
		hasConnected,
	});

	const isMacGone = useMacGone(workspace.hostId);
	const isGone = isMacGone && fleet?.isMacOffline === true;
	const macImage = useFleetHost(workspace.hostId)?.image;
	const recovery = useFleetRecovery({
		workspaceId: workspace.id,
		hostId: workspace.hostId,
		isGone,
	});

	if (isSandbox && !isAccessDenied) return null;
	if (usageRefusal?.workspaceId === workspace.hostId) return null;
	if (fleet && !isAccessDenied && !isLocalRestartInFlight && !isCheckFailing) {
		return (
			<>
				{isGone && <div aria-hidden="true" data-fleet-gone-veil="" />}
				<FleetRecoverPill
					recovery={recovery.notice}
					onContinue={recovery.onContinue}
					onOpen={recovery.onOpen}
					offlineMark={
						isGone ? (
							macImage ? (
								<FleetMacIcon image={macImage} crossed />
							) : (
								<span className="block size-1.5 rounded-full bg-current" />
							)
						) : null
					}
					label={fleet.label}
					detail={fleet.detail}
					hostName={fleet.hostName}
					downSince={fleet.since}
					note={fleet.note}
					dialing
					onRetry={
						fleet.canRetry
							? () => {
									onRetry();
									fleet.askAgain();
									recovery.onRetry();
								}
							: null
					}
				/>
			</>
		);
	}
	if (!isDegraded && !isAccessDenied && !isCheckFailing) return null;

	return (
		<ConnectionPill
			label={label}
			detail={detail}
			hostName={hostName}
			downSince={isReconnecting ? downSince : null}
			note={fleet?.note}
			dialing={isDialing}
			denied={isAccessDenied}
			actions={
				// Fleet: the amber pill only retries. Settings fix a refusal, not an outage.
				isSandbox || isDialing ? null : (
					<Link
						to="/settings/hosts/$hostId"
						params={{ hostId: workspace.hostId }}
						className="shrink-0 rounded-full px-2.5 py-0.5 font-medium text-popover-foreground/90 hover:bg-foreground/10 hover:text-foreground"
					>
						{t({ message: "Host settings" })}
					</Link>
				)
			}
			onRetry={
				isCheckFailing
					? retryChecks
					: isSandbox
						? () => {
								onRetry();
								void wakeOpenWorkspace().then(
									() => reconnectEventBusIfDown(hostUrl),
									() => {},
								);
							}
						: onRetry
			}
		/>
	);
}
