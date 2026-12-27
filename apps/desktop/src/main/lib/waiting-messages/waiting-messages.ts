import { EventEmitter } from "node:events";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import type {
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
	private rev = 0;
	private isKept = true;

	constructor(
		private readonly options: {
			path: string;
			claimMs?: number;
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

	submit(target: WaitingTarget, text: string, read: ReadUpTo): void {
		if (this.isSending(target.terminalId) || !text.trim()) return;
		this.put({ ...target, text, status: "waiting", read });
		this.changed();
	}

	/** With a `rev`, only the message as the user saw it then. */
	discard(terminalId: string, rev?: number): void {
		const message = this.messages.get(terminalId);
		if (!message || message.status === "sending") return;
		if (rev !== undefined && message.rev !== rev) return;
		this.messages.delete(terminalId);
		this.changed();
	}

	/** Gives a waiting message to one sender, who must settle it. */
	claim(terminalId: string): WaitingMessage | null {
		const message = this.messages.get(terminalId);
		if (message?.status !== "waiting") return null;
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
		const { path } = this.options;
		const text = JSON.stringify({ messages: [...this.messages.values()] });
		try {
			(this.options.write ?? writeWhole)(path, text);
			this.isKept = true;
			return true;
		} catch (error) {
			console.warn("[waiting-messages] could not save", error);
			this.isKept = false;
		}
		try {
			(this.options.remove ?? removeFile)(path);
			return true;
		} catch {
			return false;
		}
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
