import { SavedCopies } from "./saved-copies";

const router = async () =>
	(await import("renderer/lib/trpc-client")).electronTrpcClient.savedCopies;

export const savedCopies = new SavedCopies({
	read: async (terminalId) => (await router()).read.mutate({ terminalId }),
	write: async (copy) => (await router()).write.mutate(copy),
	writeNow: (copy) => window.App.writeCopyNow(copy),
	removeTerminal: async (terminalId) =>
		(await router()).removeTerminal.mutate({ terminalId }),
});

/** Main tells of sign-outs, and waits a moment for last saves before it quits. */
export function followMain(saveNow: () => Promise<void>): void {
	void router().then((copies) => {
		copies.onQuit.subscribe(undefined, {
			onData: async () => {
				try {
					await saveNow();
					await savedCopies.settled();
				} finally {
					await copies.savedForQuit.mutate().catch(() => {});
				}
			},
		});
		copies.onSignedIn.subscribe(undefined, {
			onData: (signedIn) => savedCopies.setSignedIn(signedIn),
		});
	});
}
