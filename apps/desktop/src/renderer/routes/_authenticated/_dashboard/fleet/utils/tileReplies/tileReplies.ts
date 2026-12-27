import { create } from "zustand";

export interface TileReplyState {
	text: string;
	status: "writing" | "sending" | "sent";
}

interface TileRepliesState {
	replies: Readonly<Record<string, TileReplyState>>;
	write: (terminalId: string, text: string) => void;
	/** Sends what the user wrote once, however often the tile turns away and back meanwhile. */
	submit: (
		terminalId: string,
		send: (text: string) => Promise<void>,
	) => Promise<void>;
}

/**
 * Each tile's unsent reply, in memory. It belongs to the terminal of the agent
 * the user wrote it for, so another agent in the session never gets it.
 */
export const useTileRepliesStore = create<TileRepliesState>()((set, get) => {
	const put = (terminalId: string, reply: TileReplyState) =>
		set((state) => ({ replies: { ...state.replies, [terminalId]: reply } }));
	return {
		replies: {},
		write: (terminalId, text) => {
			if (get().replies[terminalId]?.status === "sending") return;
			put(terminalId, { text, status: "writing" });
		},
		submit: async (terminalId, send) => {
			const reply = get().replies[terminalId];
			if (!reply?.text.trim() || reply.status === "sending") return;
			put(terminalId, { text: reply.text, status: "sending" });
			try {
				await send(reply.text);
				put(terminalId, { text: "", status: "sent" });
			} catch {
				put(terminalId, { text: reply.text, status: "writing" });
			}
		},
	};
});
