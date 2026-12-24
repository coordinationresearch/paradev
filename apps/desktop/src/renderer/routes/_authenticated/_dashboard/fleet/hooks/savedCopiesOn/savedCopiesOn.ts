import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import { electronTrpcClient } from "renderer/lib/trpc-client";

/** What main says about the saved copies' switch; null until it answers. */
let setting: boolean | null = null;
let listening = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
	if (setting === next) return;
	setting = next;
	terminalRuntimeRegistry.setSavedCopies(next);
	for (const listener of listeners) listener();
}

export const savedCopiesOn = {
	current: (): boolean | null => setting,
	subscribe(listener: () => void): () => void {
		listeners.add(listener);
		if (!listening) {
			listening = true;
			electronTrpcClient.savedCopies.onSwitch.subscribe(undefined, {
				onData: set,
				onError: () => {
					listening = false;
					set(false);
				},
			});
		}
		return () => listeners.delete(listener);
	},
};
