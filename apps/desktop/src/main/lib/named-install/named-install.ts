import { join } from "node:path";
import { hostIdFromMachineId } from "@superset/shared/host-info";
import { publicEnvPair } from "@superset/shared/public-env";

export interface NamedInstall {
	appName: string;
	env: Record<string, string>;
}

/**
 * A release build with its own SUPERSET_WORKSPACE_NAME runs beside the official
 * app in its own profile and data folder. Fleet: it serves the official app's host
 * (HOST_HOME_DIR), where every workspace is filed under this Mac's own host id, so
 * it reports that id too. An id of its own made the sidebar show every workspace on
 * this Mac as a remote one on an offline device.
 */
export function resolveNamedInstall({
	name,
	userHomeDir,
	machineId,
}: {
	name: string | undefined;
	userHomeDir: string;
	machineId: () => string;
}): NamedInstall | null {
	if (!name) return null;
	return {
		appName: `Paradev ${name}`,
		env: {
			...publicEnvPair("HOME_DIR", join(userHomeDir, `.paradev-${name}`)),
			HOST_CLIENT_ID: hostIdFromMachineId(machineId()),
		},
	};
}
