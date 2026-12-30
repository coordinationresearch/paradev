import { toast } from "@superset/ui/sonner";
import { create } from "zustand";

/** How long a one-click answer waits for Undo. */
export const UNDO_MS = 3000;
/** How long "Sent" stands in for the reply box, should no newer reply replace it. */
export const SENT_MS = 15_000;

export interface CardReply {
	/** What the user typed and hasn't sent. */
	draft: string;
	/** `FleetSaid.at` of the reply the draft answers. */
	draftAt: number;
	status: "idle" | "counting" | "sending" | "sent";
	/** The words on their way, or sent. */
	sending: string;
	/** When the countdown began. */
	since: number;
	/** `FleetSaid.at` of the reply the user answered, so "Sent" goes once there's a newer one. */
	at: number;
}

/** One on its way shows on any card: the session takes no other until it's there. */
export const replyStatus = (
	reply: CardReply | undefined,
	saidAt: number,
): CardReply["status"] =>
	!reply || (reply.status === "sent" && reply.at !== saidAt)
		? "idle"
		: reply.status;

/** The screen the user sent it from says why, so no toast does. */
export class ShownFailure extends Error {}

type Send = (text: string) => Promise<void>;

interface CardRepliesState {
	replies: Readonly<Record<string, CardReply>>;
	write: (id: string, at: number, draft: string) => void;
	/** Sends `text` after `delay` unless the user takes it back, with the card open or closed. */
	countDown: (
		id: string,
		at: number,
		text: string,
		send: Send,
		delay?: number,
	) => void;
	undo: (id: string) => void;
	/** Sends what the user typed at once. */
	submit: (id: string, at: number, send: Send) => Promise<void>;
}

const EMPTY: CardReply = {
	draft: "",
	draftAt: 0,
	status: "idle",
	sending: "",
	since: 0,
	at: 0,
};

/** Each session's answer from its hover card, which outlives the card. */
export const useCardRepliesStore = create<CardRepliesState>()((set, get) => {
	const timers = new Map<string, ReturnType<typeof setTimeout>>();
	const patch = (id: string, change: Partial<CardReply>) =>
		set(({ replies }) => ({
			replies: { ...replies, [id]: { ...EMPTY, ...replies[id], ...change } },
		}));
	const isBusy = (id: string) => {
		const status = get().replies[id]?.status;
		return status === "counting" || status === "sending";
	};
	const deliver = async (id: string, text: string, send: Send) => {
		patch(id, { status: "sending" });
		try {
			await send(text);
			const typed = get().replies[id]?.draft === text;
			patch(id, { status: "sent", ...(typed && { draft: "" }) });
			const sent = get().replies[id];
			setTimeout(() => {
				if (
					get().replies[id]?.status === "sent" &&
					get().replies[id]?.at === sent?.at
				)
					patch(id, { status: "idle" });
			}, SENT_MS);
		} catch (error) {
			patch(id, { status: "idle" });
			if (error instanceof ShownFailure) return;
			toast.error("Couldn't send your answer", {
				description: error instanceof Error ? error.message : undefined,
			});
		}
	};
	return {
		replies: {},
		write: (id, at, draft) => patch(id, { draft, draftAt: at }),
		countDown: (id, at, text, send, delay = UNDO_MS) => {
			if (isBusy(id)) return;
			patch(id, {
				status: "counting",
				sending: text,
				since: Date.now(),
				at,
			});
			timers.set(
				id,
				setTimeout(() => {
					timers.delete(id);
					void deliver(id, text, send);
				}, delay),
			);
		},
		undo: (id) => {
			if (get().replies[id]?.status !== "counting") return;
			clearTimeout(timers.get(id));
			timers.delete(id);
			patch(id, { status: "idle" });
		},
		submit: async (id, at, send) => {
			const text = get().replies[id]?.draft ?? "";
			if (!text.trim() || isBusy(id)) return;
			patch(id, { sending: text, at });
			await deliver(id, text, send);
		},
	};
});
