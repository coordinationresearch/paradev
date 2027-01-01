import { EventEmitter } from "node:events";
import type { SavedTerminalCopy } from "shared/types/saved-copies";
import { readSavedCopiesOn } from "./saved-copies-config";
import type { SavedCopiesStore } from "./saved-copies-store";

/**
 * Fleet: the saved copies behind their switch. Off, every copy is deleted and
 * none is written. A file that can't be read deletes nothing: it keeps the
 * last setting, or acts as off until it can be read. Emits `on` with each new
 * setting, and `quit` when windows should save now.
 */
export class SavedCopies extends EventEmitter<{
	on: [boolean];
	quit: [];
	"signed-in": [boolean];
}> {
	private setting = false;
	/** Null until the stored sign-in is read. Nothing is served or kept then. */
	private signedIn: boolean | null = null;
	private readonly known: Promise<void>;
	private windowsSaving = 0;
	private allSaved: (() => void) | null = null;

	constructor(
		private readonly store: SavedCopiesStore,
		private readonly configPath: string,
		storedSignIn: Promise<boolean>,
	) {
		super();
		this.setMaxListeners(0);
		this.known = storedSignIn.then(
			(signedIn) => {
				if (this.signedIn !== null) return;
				if (signedIn) this.signedIn = true;
				else this.signedOut();
			},
			() => {},
		);
	}

	/** Settles once it knows whether the user is signed in, or that it can't tell. */
	whenKnown(): Promise<void> {
		return this.known;
	}

	isSignedOut(): boolean {
		return this.signedIn === false;
	}

	isOn(): boolean {
		return this.setting;
	}

	reload(): void {
		const read = readSavedCopiesOn(this.configPath);
		if (read === false) this.store.clear();
		if (read === null || read === this.setting) return;
		this.setting = read;
		this.emit("on", read);
	}

	/** Settles once every window has saved, or after `limitMs`. */
	async saveForQuit(limitMs: number): Promise<void> {
		this.windowsSaving = this.setting ? this.listenerCount("quit") : 0;
		if (this.windowsSaving === 0) return;
		await new Promise<void>((resolve) => {
			const limit = setTimeout(resolve, limitMs);
			this.allSaved = () => {
				clearTimeout(limit);
				resolve();
			};
			this.emit("quit");
		});
	}

	windowSaved(): void {
		if (--this.windowsSaving === 0) this.allSaved?.();
	}

	prune(): void {
		this.store.prune();
	}

	read(terminalId: string): SavedTerminalCopy | null {
		return this.setting && this.signedIn ? this.store.read(terminalId) : null;
	}

	write(copy: SavedTerminalCopy): boolean {
		// Signed out, the window has nothing to keep for a retry.
		if (this.signedIn === false) return true;
		if (this.signedIn === null) return false;
		return this.setting && this.store.write(copy);
	}

	removeTerminal(terminalId: string): void {
		this.store.removeTerminal(terminalId);
	}

	removeWorkspace(hostId: string, workspaceId: string): void {
		this.store.removeWorkspace(hostId, workspaceId);
	}

	keepOnly(
		hostId: string,
		workspaceIds: readonly string[],
		archivedIds: readonly string[],
	): void {
		this.store.keepOnly(hostId, new Set(workspaceIds));
		for (const id of archivedIds) this.store.removeWorkspace(hostId, id);
	}

	/** Panes save as they close, which on a sign-out comes after the removal. */
	signedOut(): void {
		this.signedIn = false;
		this.store.clear();
		this.emit("signed-in", false);
	}

	/** Only a sign-in the user makes comes here, and it can be to another account. */
	signedInAgain(): void {
		if (this.signedIn !== false) this.signedOut();
		this.signedIn = true;
		this.emit("signed-in", true);
	}
}
