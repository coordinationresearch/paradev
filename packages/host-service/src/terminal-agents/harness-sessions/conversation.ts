import type { HarnessRecord } from "./types";

export type ConversationTurn = Extract<HarnessRecord, { text: string }>;

const LABELS = {
	user: "User",
	assistant: "Assistant",
	summary: "Summary of earlier turns",
	notice: "Notice",
} as const;

export const TURN_SEPARATOR = "\n\n";

export function isConversation(turn: HarnessRecord): turn is ConversationTurn {
	return "text" in turn;
}

export function renderTurn(turn: ConversationTurn): string {
	return `${LABELS[turn.kind]}: ${turn.text}`;
}

export function conversationText(turns: HarnessRecord[]): string {
	return turns.filter(isConversation).map(renderTurn).join(TURN_SEPARATOR);
}
