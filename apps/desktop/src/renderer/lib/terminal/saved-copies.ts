import {
	SAVED_COPY_MAX_BYTES,
	type SavedCopyAgent,
	type SavedTerminalCopy,
} from "shared/types/saved-copies";
import { earlierAgentRead, nextAgentRead } from "./agent-reads";

/**
 * Copies main hasn't confirmed, or won't take while the switch is off. Past
 * this a save fails, so the terminal itself is kept.
 */
const MAX_PENDING_CHARS = 10_000_000;

export interface SavedCopiesFiles {
	read(terminalId: string): Promise<SavedTerminalCopy | null>;
	/** False when it wasn't kept. */
	write(copy: SavedTerminalCopy): Promise<boolean>;
	/** The same, done when it returns. */
	writeNow(copy: SavedTerminalCopy): boolean;
	removeTerminal(terminalId: string): Promise<unknown>;
}

type Contents = Omit<
	SavedTerminalCopy,
	"terminalId" | "hostId" | "workspaceId" | "agent"
>;

const encoder = new TextEncoder();

export function fitsInCopy(buffer: string): boolean {
	return (
		buffer.length * 3 <= SAVED_COPY_MAX_BYTES ||
		encoder.encode(buffer).length <= SAVED_COPY_MAX_BYTES
	);
}

/**
 * Fleet: this window's side of the saved copies. The files are read and
 * written by main, and a terminal is built in one go, so a copy is loaded
 * before its terminal mounts. A copy just saved is served from memory until
 * its file is written.
 */
export class SavedCopies {
	private readonly pending = new Map<string, SavedTerminalCopy>();
	private readonly loaded = new Map<string, SavedTerminalCopy>();
	private readonly owners = new Map<
		string,
		{ hostId: string; workspaceId: string }
	>();
	private readonly agents = new Map<string, SavedCopyAgent | null>();
	private readonly saved = new Set<string>();
	private readonly sending = new Map<SavedTerminalCopy, Promise<void>>();
	/** Goes up with each save or removal, so an older read is not used. */
	private readonly versions = new Map<string, number>();
	/** Goes up when everything is deleted, so no older read is used. */
	private wipes = 0;
	private signIn = 0;
	private on = true;
	private signedIn = true;

	constructor(private readonly files: SavedCopiesFiles) {}

	setOn(on: boolean) {
		this.on = on;
		if (on) this.sendPending();
		else this.dropLoaded();
	}

	/** Changes with each sign-out. A terminal opened under an earlier one is not saved. */
	get account(): number {
		return this.signIn;
	}

	/** Whose terminal it is, so the copy goes when its workspace does. */
	setOwner(terminalId: string, hostId: string, workspaceId: string) {
		this.owners.set(terminalId, { hostId, workspaceId });
	}

	/** The agents a workspace's Mac listed. Its other terminals are shells. */
	setAgents(
		workspaceId: string,
		bindings: readonly (Parameters<typeof nextAgentRead>[1] & {
			terminalId: string;
			endedAt?: number;
		})[],
		now: number,
	) {
		const live = new Set<string>();
		for (const binding of bindings) {
			if (binding.endedAt !== undefined) continue;
			const { terminalId } = binding;
			live.add(terminalId);
			const before = this.agents.get(terminalId);
			this.agents.set(terminalId, nextAgentRead(before, binding, now));
		}
		for (const [terminalId, owner] of this.owners) {
			if (owner.workspaceId !== workspaceId || live.has(terminalId)) continue;
			this.agents.set(terminalId, null);
		}
	}

	/** The agent it was last known to hold; undefined when nobody knows. */
	agentOf(terminalId: string): SavedCopyAgent | null | undefined {
		return this.agents.get(terminalId);
	}

	/** Whether this run saved the terminal, so its next mount should load it. */
	savedInThisRun(terminalId: string): boolean {
		return this.saved.has(terminalId);
	}

	async load(terminalId: string): Promise<SavedTerminalCopy | null> {
		const { wipes } = this;
		const version = this.versions.get(terminalId);
		const copy =
			this.pending.get(terminalId) ??
			(await this.files.read(terminalId).catch(() => null));
		if (this.wipes !== wipes || this.versions.get(terminalId) !== version) {
			return this.load(terminalId);
		}
		if (copy) this.loaded.set(terminalId, copy);
		if (copy?.agent !== undefined) {
			const ours = this.agents.get(terminalId);
			this.agents.set(
				terminalId,
				ours === undefined ? copy.agent : earlierAgentRead(ours, copy.agent),
			);
		}
		return copy;
	}

	/** The copy a terminal being built restores from. */
	peek(terminalId: string): SavedTerminalCopy | null {
		return this.pending.get(terminalId) ?? this.loaded.get(terminalId) ?? null;
	}

	/** Its pane shows the live session, or is gone. */
	release(terminalId: string) {
		this.loaded.delete(terminalId);
	}

	/** False when there is no room to hold it until main takes it. */
	save(terminalId: string, contents: Contents): boolean {
		if (!this.signedIn) return true;
		let held = contents.buffer.length;
		for (const [id, { buffer }] of this.pending) {
			if (id !== terminalId) held += buffer.length;
		}
		if (held > MAX_PENDING_CHARS) return false;
		const copy: SavedTerminalCopy = {
			terminalId,
			hostId: "",
			workspaceId: "",
			...this.owners.get(terminalId),
			agent: this.agents.get(terminalId),
			...contents,
		};
		this.loaded.delete(terminalId);
		this.pending.delete(terminalId);
		this.pending.set(terminalId, copy);
		this.saved.add(terminalId);
		this.changed(terminalId);
		this.sendPending();
		return true;
	}

	remove(terminalId: string) {
		this.pending.delete(terminalId);
		this.loaded.delete(terminalId);
		this.saved.delete(terminalId);
		this.owners.delete(terminalId);
		this.agents.delete(terminalId);
		this.changed(terminalId);
		void this.files.removeTerminal(terminalId).catch(() => {});
	}

	/** Signed out, nothing of the user's stays here and closing panes save nothing. */
	setSignedIn(signedIn: boolean) {
		this.signedIn = signedIn;
		if (signedIn) return;
		this.signIn++;
		this.pending.clear();
		this.saved.clear();
		this.dropLoaded();
	}

	/** The window is closing, so nothing sent now would be answered. */
	writePendingNow() {
		if (!this.on) return;
		for (const [terminalId, copy] of this.pending) {
			if (this.files.writeNow(copy)) this.pending.delete(terminalId);
		}
	}

	/** Main has answered every save sent so far. */
	async settled(): Promise<void> {
		await Promise.all(this.sending.values());
	}

	private dropLoaded() {
		this.wipes++;
		this.loaded.clear();
	}

	private sendPending() {
		if (!this.on) return;
		for (const copy of this.pending.values()) {
			if (this.sending.has(copy)) continue;
			const sent = this.files
				.write(copy)
				.catch(() => false)
				.then((kept) => {
					this.sending.delete(copy);
					if (kept && this.pending.get(copy.terminalId) === copy) {
						this.pending.delete(copy.terminalId);
					}
				});
			this.sending.set(copy, sent);
		}
	}

	private changed(terminalId: string) {
		this.versions.set(terminalId, (this.versions.get(terminalId) ?? 0) + 1);
	}
}
