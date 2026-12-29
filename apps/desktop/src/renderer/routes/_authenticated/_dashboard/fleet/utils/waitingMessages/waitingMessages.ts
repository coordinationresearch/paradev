import type {
	ReadUpTo,
	SendOutcome,
	WaitingMessage,
	WaitingMessagesNow,
	WaitingTarget,
} from "shared/types/waiting-messages";
import { WAITING_MESSAGE_MAX_CHARS } from "shared/types/waiting-messages";
import { create } from "zustand";

/** What main does with them (main/lib/waiting-messages). */
export interface WaitingMessagesMain {
	onChange(onData: (now: WaitingMessagesNow) => void): () => void;
	write(target: WaitingTarget, text: string): Promise<void>;
	submit(target: WaitingTarget, text: string, read: ReadUpTo): Promise<void>;
	discard(terminalId: string, rev?: number): Promise<void>;
	claim(terminalId: string): Promise<WaitingMessage | null>;
	settle(terminalId: string, rev: number, outcome: SendOutcome): Promise<void>;
}

const router = async () =>
	(await import("renderer/lib/trpc-client")).electronTrpcClient.savedCopies
		.waiting;

const realMain: WaitingMessagesMain = {
	onChange: (onData) => {
		let isStopped = false;
		let stop = () => {};
		void router().then(({ onChange }) => {
			if (isStopped) return;
			stop = onChange.subscribe(undefined, { onData }).unsubscribe;
		});
		return () => {
			isStopped = true;
			stop();
		};
	},
	write: async (target, text) =>
		(await router()).write.mutate({ target, text }),
	submit: async (target, text, read) =>
		(await router()).submit.mutate({ target, text, read }),
	discard: async (terminalId, rev) =>
		(await router()).discard.mutate({ terminalId, rev }),
	claim: async (terminalId) => (await router()).claim.mutate({ terminalId }),
	settle: async (terminalId, rev, outcome) =>
		(await router()).settle.mutate({ terminalId, rev, outcome }),
};

interface WaitingMessagesState extends WaitingMessagesNow {
	write: (target: WaitingTarget, text: string) => void;
	submit: (target: WaitingTarget, text: string, read: ReadUpTo) => void;
	discard: (terminalId: string, rev?: number) => void;
	claim: WaitingMessagesMain["claim"];
	settle: WaitingMessagesMain["settle"];
	/** Macs that answer, but are on a version that takes no waiting messages. */
	olderMacs: ReadonlySet<string>;
	setOlderMac: (hostId: string, isOlder: boolean) => void;
	/** Mirrors main's messages until the function it returns is called. */
	follow: () => () => void;
}

/**
 * This window's view of the messages main holds. It shows typing at once, and
 * takes nothing from main for a terminal until main has all the user typed there.
 */
export const createWaitingMessagesStore = (main: WaitingMessagesMain) =>
	create<WaitingMessagesState>()((set, get) => {
		let latest: WaitingMessagesNow = { messages: {}, isKept: true };
		/** Calls main hasn't answered, by terminal id. */
		const unanswered = new Map<string, number>();

		const take = () => {
			const messages = { ...latest.messages };
			for (const terminalId of unanswered.keys()) {
				const ours = get().messages[terminalId];
				if (ours) messages[terminalId] = ours;
				else delete messages[terminalId];
			}
			set({ messages, isKept: latest.isKept });
		};
		const show = (terminalId: string, message: WaitingMessage | null) =>
			set(({ messages: { [terminalId]: _, ...others } }) => ({
				messages: message ? { ...others, [terminalId]: message } : others,
			}));
		const tell = async (terminalId: string, call: Promise<void>) => {
			unanswered.set(terminalId, (unanswered.get(terminalId) ?? 0) + 1);
			try {
				await call;
			} catch (error) {
				console.warn("[waiting-messages] main took no change", error);
			}
			const left = (unanswered.get(terminalId) ?? 1) - 1;
			if (left > 0) return void unanswered.set(terminalId, left);
			unanswered.delete(terminalId);
			// Main tells of a change before it answers the call that made it.
			take();
		};
		const isSending = (terminalId: string) =>
			get().messages[terminalId]?.status === "sending";
		const ours = (
			target: WaitingTarget,
			text: string,
			status: "writing" | "waiting",
			read: ReadUpTo,
		): WaitingMessage => ({
			...target,
			text,
			status,
			read,
			rev: -1,
			changedAt: Date.now(),
		});

		return {
			...latest,
			write: (target, typed) => {
				const { terminalId } = target;
				if (isSending(terminalId)) return;
				const text = typed.slice(0, WAITING_MESSAGE_MAX_CHARS);
				show(terminalId, text ? ours(target, text, "writing", null) : null);
				void tell(terminalId, main.write(target, text));
			},
			submit: (target, text, read) => {
				const { terminalId } = target;
				if (isSending(terminalId) || !text.trim()) return;
				show(terminalId, ours(target, text, "waiting", read));
				void tell(terminalId, main.submit(target, text, read));
			},
			discard: (terminalId, rev) => {
				if (isSending(terminalId)) return;
				if (rev === undefined) show(terminalId, null);
				void tell(terminalId, main.discard(terminalId, rev));
			},
			olderMacs: new Set(),
			setOlderMac: (hostId, isOlder) => {
				if (get().olderMacs.has(hostId) === isOlder) return;
				const olderMacs = new Set(get().olderMacs);
				if (isOlder) olderMacs.add(hostId);
				else olderMacs.delete(hostId);
				set({ olderMacs });
			},
			claim: main.claim,
			settle: main.settle,
			follow: () =>
				main.onChange((now) => {
					latest = now;
					take();
				}),
		};
	});

export const useWaitingMessagesStore = createWaitingMessagesStore(realMain);
