import { EventEmitter } from "node:events";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import type {
	Queued,
	ReadUpTo,
	SendOutcome,
	WaitingMessage,
	WaitingMessagesNow,
	WaitingTarget,
} from "shared/types/waiting-messages";
import { z } from "zod";
import { waitingMessageSchema } from "./waiting-messages-schema";

/** A terminal that closed can leave one nobody opens again. */
const KEPT_MS = 30 * 24 * 60 * 60 * 1000;
/** Longer than a window waits for a Mac's answer. */
const CLAIM_MS = 40_000;
/** Longer than the chat takes to send one or give up. */
const TURN_MS = 50_000;

const fileSchema = z.object({ messages: z.array(z.unknown()) });

/**
 * Fleet: the messages written on saved copies, for agents on Macs that don't
 * answer. One owner for every window, and each change is synchronous, so an
 * edit, a discard and a send can't cross. One file, so an update's restart
 * loses none. Emits `change` with all of them after each change.
 */
export class WaitingMessages extends EventEmitter<{
	change: [WaitingMessagesNow];
}> {
	private readonly messages = new Map<string, WaitingMessage>();
	private readonly claims = new Map<string, ReturnType<typeof setTimeout>>();
	private readonly turns = new Map<
		string,
		{ id: number; timer: ReturnType<typeof setTimeout> }
	>();
	private lastTurn = 0;
	private rev = 0;
	private isKept = true;

	constructor(
		private readonly options: {
			path: string;
			claimMs?: number;
			turnMs?: number;
			write?: (path: string, text: string) => void;
			remove?: (path: string) => void;
		},
	) {
		super();
		this.setMaxListeners(0);
		this.load();
	}

	now(): WaitingMessagesNow {
		return {
			messages: Object.fromEntries(this.messages),
			isKept: this.isKept,
		};
	}

	/** Editing a message takes it back until the user presses Return again. */
	write(target: WaitingTarget, text: string): void {
		if (this.isSending(target.terminalId)) return;
		if (text) this.put({ ...target, text, status: "writing", read: null });
		else this.messages.delete(target.terminalId);
		this.changed();
	}

	/** With a `rev`, only the message as the user saw it then. */
	submit(
		target: WaitingTarget,
		text: string,
		read: ReadUpTo,
		rev?: number,
	): void {
		if (this.isSending(target.terminalId) || !text.trim()) return;
		if (rev !== undefined && this.messages.get(target.terminalId)?.rev !== rev)
			return;
		this.put({ ...target, text, status: "waiting", read });
		this.changed();
	}

	/**
	 * Takes a message from the chat's box, which forgets it once this says
	 * "queued". So it's on disk by then, and never replaces another one.
	 */
	queue(target: WaitingTarget, text: string, read: ReadUpTo): Queued {
		const { terminalId } = target;
		if (this.messages.has(terminalId)) return "behind";
		this.put({ ...target, text, status: "waiting", read });
		try {
			this.writeAll();
		} catch (error) {
			console.warn("[waiting-messages] could not queue", error);
			this.messages.delete(terminalId);
			return "unsaved";
		}
		this.tell();
		return "queued";
	}

	/** Lets the chat send to a terminal itself. Until it ends, nothing here goes there. */
	takeTurn(terminalId: string): number | null {
		const status = this.messages.get(terminalId)?.status;
		if (status === "waiting" || status === "sending") return null;
		if (this.turns.has(terminalId)) return null;
		const id = ++this.lastTurn;
		const timer = setTimeout(
			() => this.endTurn(terminalId, id),
			this.options.turnMs ?? TURN_MS,
		);
		timer.unref?.();
		this.turns.set(terminalId, { id, timer });
		return id;
	}

	endTurn(terminalId: string, id: number): void {
		const turn = this.turns.get(terminalId);
		if (turn?.id !== id) return;
		clearTimeout(turn.timer);
		this.turns.delete(terminalId);
		if (this.messages.has(terminalId)) this.tell();
	}

	/**
	 * With a `rev`, only the message as the user saw it then. Its words, or null when
	 * it wasn't taken out.
	 */
	discard(terminalId: string, rev?: number): string | null {
		const message = this.messages.get(terminalId);
		if (!message || message.status === "sending") return null;
		if (rev !== undefined && message.rev !== rev) return null;
		this.messages.delete(terminalId);
		this.changed();
		return message.text;
	}

	/** Ends the notice of a held message, in every window. Its words stay. */
	markNoticed(terminalId: string, rev: number): void {
		const message = this.messages.get(terminalId);
		if (message?.status !== "held" || message.rev !== rev) return;
		if (message.isNoticed) return;
		this.messages.set(terminalId, { ...message, isNoticed: true });
		try {
			this.writeAll();
		} catch (error) {
			// The older file stays: it has the same words.
			console.warn("[waiting-messages] could not save a closed notice", error);
		}
		this.tell();
	}

	/** Gives a waiting message to one sender, who must settle it. */
	claim(terminalId: string): WaitingMessage | null {
		const message = this.messages.get(terminalId);
		if (message?.status !== "waiting" || this.turns.has(terminalId))
			return null;
		const claimed = this.put({ ...message, status: "sending" });
		if (!this.save()) {
			// The file still says it waits, so a restart would send it again.
			this.put(message);
			this.tell();
			return null;
		}
		const timer = setTimeout(
			() =>
				this.settle(terminalId, claimed.rev, {
					status: "held",
					why: "in-doubt",
				}),
			this.options.claimMs ?? CLAIM_MS,
		);
		timer.unref?.();
		this.claims.set(terminalId, timer);
		this.tell();
		return claimed;
	}

	settle(terminalId: string, rev: number, outcome: SendOutcome): void {
		const message = this.messages.get(terminalId);
		if (message?.status !== "sending" || message.rev !== rev) return;
		this.endClaim(terminalId);
		if (outcome.status === "sent") this.messages.delete(terminalId);
		else this.put({ ...message, ...outcome });
		this.changed();
	}

	/** Signed out, or in to what may be another account. */
	clear(): void {
		for (const terminalId of [...this.claims.keys()]) this.endClaim(terminalId);
		this.messages.clear();
		for (const [terminalId, { id }] of [...this.turns]) {
			this.endTurn(terminalId, id);
		}
		this.changed();
	}

	private isSending(terminalId: string): boolean {
		return this.messages.get(terminalId)?.status === "sending";
	}

	private endClaim(terminalId: string): void {
		clearTimeout(this.claims.get(terminalId));
		this.claims.delete(terminalId);
	}

	private put(message: Omit<WaitingMessage, "rev" | "changedAt">) {
		const next = { ...message, rev: ++this.rev, changedAt: Date.now() };
		if (next.status !== "held") {
			delete next.why;
			delete next.detail;
			delete next.isNoticed;
		}
		this.messages.set(next.terminalId, next);
		return next;
	}

	private changed(): void {
		this.save();
		this.tell();
	}

	private tell(): void {
		this.emit("change", this.now());
	}

	/**
	 * False when an older file is still there. A save that failed removes it, so
	 * a restart can't bring back a message the user changed, or send one twice.
	 */
	private save(): boolean {
		try {
			this.writeAll();
			return true;
		} catch (error) {
			console.warn("[waiting-messages] could not save", error);
			this.isKept = false;
		}
		try {
			(this.options.remove ?? removeFile)(this.options.path);
			return true;
		} catch {
			return false;
		}
	}

	private writeAll(): void {
		const { path, write = writeWhole } = this.options;
		write(path, JSON.stringify({ messages: [...this.messages.values()] }));
		this.isKept = true;
	}

	private load(): void {
		let stored: unknown[] = [];
		let isChanged = false;
		try {
			const text = readFileSync(this.options.path, "utf8");
			stored = fileSchema.parse(JSON.parse(text)).messages;
		} catch {}
		for (const entry of stored) {
			const message = waitingMessageSchema.safeParse(entry).data;
			if (!message || Date.now() - message.changedAt > KEPT_MS) {
				isChanged = true;
				continue;
			}
			this.rev = Math.max(this.rev, message.rev);
			this.messages.set(message.terminalId, message);
		}
		// It was going out when the app ended, so nobody heard the answer.
		for (const message of [...this.messages.values()]) {
			if (message.status !== "sending") continue;
			this.put({ ...message, status: "held", why: "in-doubt" });
			isChanged = true;
		}
		if (isChanged) this.save();
	}
}

function writeWhole(path: string, text: string): void {
	const partial = `${path}.partial`;
	writeFileSync(partial, text, { mode: 0o600 });
	renameSync(partial, path);
}

function removeFile(path: string): void {
	rmSync(path, { force: true });
}
