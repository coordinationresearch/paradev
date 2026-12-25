import { useWorkspaceHostOptions } from "renderer/routes/_authenticated/components/DashboardNewWorkspaceModal/components/DashboardNewWorkspaceForm/components/DevicePicker/hooks/useWorkspaceHostOptions";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { useShallow } from "zustand/react/shallow";
import { launchHost, launchRules } from "../../utils/launchRules";
import { useFleetOverlay } from "../../utils/newWorkspaceOverlay";

/** The host the overlay starts on, by the launcher's rules; upstream's everywhere else. */
export function useFleetLaunchHost(upstream: string | null): string | null {
	const inOverlay = useFleetOverlay();
	const { machineId } = useLocalHostService();
	const { otherHosts } = useWorkspaceHostOptions();
	const launch = launchRules.useStore(
		useShallow(({ from, pickedHost, route }) => ({ from, pickedHost, route })),
	);
	if (!inOverlay) return upstream;
	return launchHost(
		launch,
		upstream,
		(hostId) =>
			hostId === machineId ||
			otherHosts.some((host) => host.id === hostId && host.isOnline),
	);
}
