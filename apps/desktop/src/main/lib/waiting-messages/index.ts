import { join } from "node:path";
import { app } from "electron";
import { savedCopies } from "../saved-copies";
import { WaitingMessages } from "./waiting-messages";

let running: WaitingMessages | null = null;

/** Fleet: started by the first window that asks. */
export function waitingMessages(): WaitingMessages {
	if (running) return running;
	const messages = new WaitingMessages({
		path: join(app.getPath("userData"), "waiting-messages.json"),
	});
	running = messages;
	const copies = savedCopies();
	// Either way: a sign-in the user makes can be to another account.
	copies.on("signed-in", () => messages.clear());
	void copies.whenKnown().then(() => {
		if (copies.isSignedOut()) messages.clear();
	});
	return messages;
}
