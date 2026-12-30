import { useSyncExternalStore } from "react";

const KEY = "fleet.terminalChatViews";
const CHAT = "chat";

/** One choice for every session, saved. */
let isChatChosen = readSaved();
/** The panes that show their terminal for now, whatever the user chose, to answer something there. */
let shownForNow: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

function readSaved(): boolean {
	try {
		return localStorage.getItem(KEY) === CHAT;
	} catch {
		return false;
	}
}

function changed() {
	for (const listener of listeners) listener();
}

/** One pane's own terminal: another pane with it, or another terminal in this pane, is another place. */
export function shownIn(paneId: string, terminalId: string): string {
	return `${paneId} ${terminalId}`;
}

export const terminalView = {
	isChosen: () => isChatChosen,
	isChat: (shown: string) => isChatChosen && !shownForNow.has(shown),
	/** For every session, now and from now on. */
	choose(isChat: boolean) {
		isChatChosen = isChat;
		shownForNow = new Set();
		try {
			localStorage.setItem(KEY, isChat ? CHAT : "cli");
		} catch {
			// It still holds until the app closes.
		}
		changed();
	},
	/** Shows the terminal in this pane alone, until the user leaves it or chooses a view. */
	showTerminal(shown: string) {
		if (!isChatChosen || shownForNow.has(shown)) return;
		shownForNow = new Set([...shownForNow, shown]);
		changed();
	},
	leave(shown: string) {
		if (!shownForNow.has(shown)) return;
		shownForNow = new Set([...shownForNow].filter((other) => other !== shown));
		changed();
	},
	/** Another window saved a choice. */
	readAgain() {
		const saved = readSaved();
		if (saved === isChatChosen) return;
		isChatChosen = saved;
		shownForNow = new Set();
		changed();
	},
	subscribe(listener: () => void) {
		listeners.add(listener);
		return () => {
			listeners.delete(listener);
		};
	},
};

if (typeof window !== "undefined") {
	window.addEventListener?.("storage", ({ key }) => {
		if (key === KEY) terminalView.readAgain();
	});
}

/** Whether this pane shows its agent as a chat, when it has one. */
export function useIsChatView(shown: string): boolean {
	return useSyncExternalStore(terminalView.subscribe, () =>
		terminalView.isChat(shown),
	);
}

/** The agents whose session file Fleet can draw (host's fleet-terminal-chat). */
export function hasChatView(
	agent: { agentId: string; endedAt?: number } | undefined,
): agent is { agentId: "claude" | "codex" } {
	if (!agent || agent.endedAt !== undefined) return false;
	return agent.agentId === "claude" || agent.agentId === "codex";
}
