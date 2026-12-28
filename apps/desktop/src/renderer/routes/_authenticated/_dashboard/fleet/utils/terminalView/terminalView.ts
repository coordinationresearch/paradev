import { useSyncExternalStore } from "react";

const KEY = "fleet.terminalChatViews";
/** A terminal closed on another Mac never says so here, so the oldest goes. */
const MOST = 100;

/** The terminals the user left in the chat view, the last one switched at the end. */
let inChat = readSaved();
const listeners = new Set<() => void>();

function readSaved(): readonly string[] {
	try {
		const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
		return Array.isArray(saved)
			? saved.filter((id): id is string => typeof id === "string")
			: [];
	} catch {
		return [];
	}
}

export const terminalView = {
	isChat: (terminalId: string) => inChat.includes(terminalId),
	setChat(terminalId: string, isChat: boolean) {
		if (inChat.includes(terminalId) === isChat) return;
		const others = inChat.filter((id) => id !== terminalId);
		inChat = isChat ? [...others, terminalId].slice(-MOST) : others;
		try {
			localStorage.setItem(KEY, JSON.stringify(inChat));
		} catch {
			// It still holds until the app closes.
		}
		for (const listener of listeners) listener();
	},
	subscribe(listener: () => void) {
		listeners.add(listener);
		return () => {
			listeners.delete(listener);
		};
	},
};

/** Whether the user left this terminal in the chat view. */
export function useIsChatView(terminalId: string): boolean {
	return useSyncExternalStore(terminalView.subscribe, () =>
		terminalView.isChat(terminalId),
	);
}

/** The agents whose session file Fleet can draw (host's fleet-terminal-chat). */
export function hasChatView(
	agent: { agentId: string; endedAt?: number } | undefined,
): agent is { agentId: "claude" | "codex" } {
	if (!agent || agent.endedAt !== undefined) return false;
	return agent.agentId === "claude" || agent.agentId === "codex";
}
