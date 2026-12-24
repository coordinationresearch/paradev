import { resolveUserHomeDir } from "@superset/agent-setup/paths";
import { getMachineId } from "@superset/shared/host-info";
import { app } from "electron";
import { getWorkspaceName } from "shared/env.shared";
import { resolveNamedInstall } from "../named-install";
import { pinLegacyAppName } from "./legacy-app-name";

// Dev builds get their own profile in main/index.ts.
const namedInstall = app.isPackaged
	? resolveNamedInstall({
			name: getWorkspaceName(),
			userHomeDir: resolveUserHomeDir(),
			machineId: getMachineId,
		})
	: null;

if (namedInstall) {
	app.setName(namedInstall.appName);
	// Overwrites what a launch from the official app's terminal would pass down.
	Object.assign(process.env, namedInstall.env);
} else {
	pinLegacyAppName();
}
