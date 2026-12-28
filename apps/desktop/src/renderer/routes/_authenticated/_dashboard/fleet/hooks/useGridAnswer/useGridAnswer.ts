import type { FleetSaid } from "shared/types/fleet-said";
import {
	replyStatus,
	ShownFailure,
	useCardRepliesStore,
} from "../../utils/cardReplies";
import { useGridShownStore } from "../../utils/gridShortcuts";
import { SETTLE_MS, useGridSlotsStore } from "../../utils/gridSlots";
import type { QueueItem } from "../../utils/queue";
import type { SessionCard } from "../../utils/sessionCard";
import { useCardSend } from "../useCardSend";
import { useIsDrafting } from "../useIsDrafting";

/** How long ⌘Z can still stop an answer, as on the phone. */
export const GRID_UNDO_MS = 4000;

export interface GridAnswer {
	/** What the answer button says, or null when a yes would answer nothing. */
	label: string | null;
	/** An answer on its way: "Sending “Yes”". */
	sending: string | null;
	/** The user's writing the user's own in the chat, so the button would add to it. */
	isTyping: boolean;
	draft: string;
	/** The draft was for what the session said before. */
	isOldDraft: boolean;
	write: (text: string) => void;
	/** Sends the recommendation. False when there's none to send. */
	answer: () => boolean;
	/** Sends what the user wrote in the reply box. */
	submit: () => void;
}

function whyNot(error: unknown): string {
	const reason = error instanceof Error ? error.message : "";
	return reason && reason !== "Failed to fetch"
		? reason
		: "Its Mac didn't answer";
}

/** Answers a session from the grid, which brings the next one in. */
export function useGridAnswer(
	item: QueueItem,
	card: SessionCard,
	said: FleetSaid | null,
): GridAnswer {
	const { id } = item;
	const reply = useCardRepliesStore((state) => state.replies[id]);
	const isTyping = useIsDrafting(id);
	const sendToAgent = useCardSend(item, said);
	const send = async (text: string) => {
		try {
			await sendToAgent(text);
		} catch (error) {
			const reason = whyNot(error);
			const isTold = useGridSlotsStore.getState().failed(id, reason);
			throw isTold && useGridShownStore.getState().isShown
				? new ShownFailure(reason)
				: error;
		}
	};
	const status = replyStatus(reply, said?.at ?? 0);
	const { quick } = card;
	const draft = reply?.draft ?? "";
	return {
		label: quick && (quick.text === "Yes" ? quick.label : quick.text),
		sending:
			status === "idle"
				? null
				: `${status === "sent" ? "Sent" : "Sending"} “${reply?.sending}”`,
		isTyping,
		draft,
		isOldDraft: !!draft && reply?.draftAt !== said?.at,
		write: (text) =>
			said && useCardRepliesStore.getState().write(id, said.at, text),
		answer: () => {
			const { movedAt, leave } = useGridSlotsStore.getState();
			// A second press was for the session that just left.
			if (Date.now() - movedAt < SETTLE_MS) return true;
			if (!quick || !said || status !== "idle" || isTyping) return false;
			useCardRepliesStore
				.getState()
				.countDown(id, said.at, quick.text, send, GRID_UNDO_MS);
			leave(item, "sent");
			return true;
		},
		submit: () => {
			if (!said || !draft.trim() || status !== "idle") return;
			void useCardRepliesStore.getState().submit(id, said.at, send);
			useGridSlotsStore.getState().leave(item, "sent");
		},
	};
}
