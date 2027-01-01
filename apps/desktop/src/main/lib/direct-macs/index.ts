// Fleet: see direct-macs.ts. This file only ties it to Electron.
import { unwatchFile, watchFile } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { getHostId } from "@superset/shared/host-info";
import { powerMonitor } from "electron";
import log from "electron-log/main";
import { authEvents } from "lib/trpc/routers/auth/utils/auth-functions";
import { SUPERSET_HOME_DIR } from "../app-environment";
import { readFleetHosts } from "../fleet-hosts/fleet-hosts";
import { FLEET_PARADEV_DIR } from "../fleet-upkeep/fleet-upkeep";
import { IS_TEST_COPY } from "../named-install/this-install";
import { DirectMacs, sweepSocketRoot } from "./direct-macs";
import { hostProbe } from "./host-probe";
import { openSshSession } from "./ssh-session";

const CONFIG_PATH = join(FLEET_PARADEV_DIR, "direct-macs.json");
const WATCHED = [CONFIG_PATH, join(homedir(), ".config/fleet/hosts.json")];
const WATCH_MS = 5_000;
// Starting up clears this folder, which in a test copy would cut the installed app's links.
const SOCKET_ROOT = join(
	tmpdir(),
	IS_TEST_COPY ? "pf-direct-test" : "pf-direct",
);

const loopDelay = monitorEventLoopDelay({ resolution: 20 });

/** A packaged window is a file: its sockets say `file://`, its fetches nothing. */
function windowOrigins(): Set<string> {
	const origins = new Set(["null", "file://"]);
	const dev = process.env.ELECTRON_RENDERER_URL;
	if (dev) origins.add(new URL(dev).origin);
	return origins;
}

export const directMacs = new DirectMacs({
	configPath: CONFIG_PATH,
	statePath: join(
		IS_TEST_COPY ? SUPERSET_HOME_DIR : FLEET_PARADEV_DIR,
		"direct-macs-state.json",
	),
	socketRoot: SOCKET_ROOT,
	ownHostId: getHostId(),
	origins: windowOrigins(),
	readHosts: () => readFleetHosts(),
	openSession: openSshSession,
	probe: hostProbe,
	log: (message) => log.info(`[direct-macs] ${message}`),
	loopDelayMs: () => {
		const p95 = loopDelay.percentile(95) / 1e6;
		loopDelay.reset();
		return Number.isFinite(p95) ? p95 : 0;
	},
});

let started = false;

/** Called when the first window asks; main never opens a link by itself. */
export function startDirectMacs(): void {
	if (started) return;
	started = true;
	loopDelay.enable();
	sweepSocketRoot(SOCKET_ROOT);
	const reload = () => void directMacs.reload();
	for (const path of WATCHED) watchFile(path, { interval: WATCH_MS }, reload);
	powerMonitor.on("resume", () => directMacs.nudge());
	// Another account must never use this one's links.
	authEvents.on("token-cleared", () => directMacs.stopAll("signed out"));
	authEvents.on("token-saved", () => directMacs.stopAll("signed in again"));
	reload();
}

export function stopDirectMacs(): void {
	for (const path of WATCHED) unwatchFile(path);
	directMacs.stopAll("the app is quitting");
}
