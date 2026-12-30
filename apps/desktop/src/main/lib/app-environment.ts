import { chmodSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { moveLegacyAppHome } from "@superset/agent-setup/legacy-home-move";
import { resolveUserHomeDir } from "@superset/agent-setup/paths";
import { publicEnvPair, readPublicEnv } from "@superset/shared/public-env";
import { takesNamedHome } from "./named-install/named-home";
import { INSTALL_NAME } from "./named-install/this-install";

const workspace = INSTALL_NAME;
if (
	takesNamedHome({
		name: workspace,
		production: process.env.NODE_ENV === "production",
		appProcess: process.type === "browser",
		givenHome: readPublicEnv("HOME_DIR"),
	})
) {
	Object.assign(
		process.env,
		publicEnvPair(
			"HOME_DIR",
			join(resolveUserHomeDir(), `.paradev-${workspace}`),
		),
	);
}
const appHome = moveLegacyAppHome();
if (appHome.move === "moved") {
	console.log("[app-environment] Moved the app home to", appHome.homeDir);
} else if (appHome.move === "failed") {
	console.warn(
		"[app-environment] Could not move the app home; using",
		appHome.homeDir,
	);
}

Object.assign(process.env, publicEnvPair("HOME_DIR", appHome.homeDir));

export const SUPERSET_HOME_DIR = appHome.homeDir;
// Fleet: a packaged named build serves no host of its own. Its host would share this Mac's host ID with an empty
// database, so it adopts (or starts) the official app's host in ~/.paradev and both apps see the same projects.
export const HOST_HOME_DIR =
	workspace && process.env.NODE_ENV === "production"
		? join(resolveUserHomeDir(), ".paradev")
		: SUPERSET_HOME_DIR;

export const SUPERSET_HOME_DIR_MODE = 0o700;
export const SUPERSET_SENSITIVE_FILE_MODE = 0o600;

export function ensureSupersetHomeDirExists(): void {
	if (!existsSync(SUPERSET_HOME_DIR)) {
		mkdirSync(SUPERSET_HOME_DIR, {
			recursive: true,
			mode: SUPERSET_HOME_DIR_MODE,
		});
	}

	// Best-effort repair if the directory already existed with weak permissions.
	try {
		chmodSync(SUPERSET_HOME_DIR, SUPERSET_HOME_DIR_MODE);
	} catch (error) {
		console.warn(
			"[app-environment] Failed to chmod Paradev home dir (best-effort):",
			SUPERSET_HOME_DIR,
			error,
		);
	}
}

// For lowdb - use our own path instead of app.getPath("userData")
export const APP_STATE_PATH = join(SUPERSET_HOME_DIR, "app-state.json");

// Window geometry state (separate from UI state - main process only, sync I/O)
export const WINDOW_STATE_PATH = join(SUPERSET_HOME_DIR, "window-state.json");
