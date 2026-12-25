import { watchFile } from "node:fs";
import { join } from "node:path";
import { app, ipcMain } from "electron";
import {
	authEvents,
	loadToken,
} from "lib/trpc/routers/auth/utils/auth-functions";
import { WRITE_COPY_NOW_CHANNEL } from "shared/types/saved-copies";
import { FLEET_PARADEV_DIR } from "../fleet-upkeep/fleet-upkeep";
import { SavedCopies } from "./saved-copies";
import { SavedCopiesStore } from "./saved-copies-store";
import { savedCopySchema } from "./saved-copy-schema";

const CONFIG_PATH = join(FLEET_PARADEV_DIR, "saved-copies.json");
const WATCH_MS = 5_000;
const PRUNE_MS = 6 * 60 * 60 * 1000;

let running: SavedCopies | null = null;

/** Fleet: started by the first window that asks. */
export function savedCopies(): SavedCopies {
	if (running) return running;
	const copies = new SavedCopies(
		new SavedCopiesStore({
			dir: join(app.getPath("userData"), "terminal-copies"),
		}),
		CONFIG_PATH,
		loadToken().then(({ token }) => token !== null),
	);
	running = copies;
	copies.reload();
	copies.prune();
	watchFile(CONFIG_PATH, { interval: WATCH_MS }, () => copies.reload());
	setInterval(() => copies.prune(), PRUNE_MS).unref();
	authEvents.on("token-cleared", () => copies.signedOut());
	authEvents.on("token-saved", () => copies.signedInAgain());
	return copies;
}

/** Fleet: a closing window's last saves. It waits for each, since nothing it starts then would finish. */
export function registerSavedCopiesIpc(): void {
	ipcMain.on(WRITE_COPY_NOW_CHANNEL, (event, input: unknown) => {
		let kept = false;
		try {
			const copy = savedCopySchema.safeParse(input).data;
			kept = copy ? savedCopies().write(copy) : false;
		} finally {
			// The window is blocked until this is set.
			event.returnValue = kept;
		}
	});
}

const QUIT_SAVE_LIMIT_MS = 500;

/** Fleet: a quit ends the app at once, with no closing event in its windows. */
export async function saveCopiesForQuit(): Promise<void> {
	await running?.saveForQuit(QUIT_SAVE_LIMIT_MS);
}
