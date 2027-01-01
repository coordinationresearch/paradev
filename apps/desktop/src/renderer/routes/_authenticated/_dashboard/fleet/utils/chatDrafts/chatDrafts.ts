import { pressesReturn } from "renderer/lib/terminal/terminal-typed-keys";
import { create } from "zustand";

const ESC = "\x1b";
const CTRL_C = "\x03";
const CTRL_U = "\x15";
const PASTE = new RegExp(`${ESC}\\[20[01]~`, "g");
const DELETE_WORD = new RegExp(`${ESC}\\x7f|\\x17`);
// Plain, or in the kitty protocol.
const CLEAR = new RegExp(`${CTRL_C}|${CTRL_U}|${ESC}\\[(?:99|117);5u`);
/** A line the user added: ⇧Return or ⌘Return, or a break in a paste. */
const NEW_LINE = new RegExp(`${ESC}?\\r\\n?|${ESC}\\[13;2u`, "g");
const SEQUENCE = new RegExp(
	`${ESC}\\[[\\d;:?<>]*[A-Za-z~]|${ESC}O[A-Za-z]|${ESC}.?`,
	"g",
);

/**
 * What stands in an agent's prompt after `data` was typed. Good enough to tell
 * an empty prompt from one the user's writing in: it doesn't follow the cursor.
 */
export function draftAfter(draft: string, data: string): string {
	const typed = data.replace(PASTE, "");
	if (pressesReturn(data) || CLEAR.test(typed)) return "";
	if (DELETE_WORD.test(typed)) return draft.replace(/\S*\s*$/, "");
	let next = draft;
	for (const char of typed.replace(NEW_LINE, "\n").replace(SEQUENCE, "")) {
		if (char === "\x7f") next = next.slice(0, -1);
		else if (char >= " " || char === "\n") next += char;
	}
	return next;
}

/** By terminal, what the user typed there and hasn't sent. */
type Drafts = Readonly<Record<string, string>>;

/** Whether one stands with an open agent. With no agents read yet, any counts. */
export function isDrafting(
	drafts: Drafts | undefined,
	agents: ReadonlyMap<string, { endedAt?: number | null }>,
): boolean {
	return Object.entries(drafts ?? {}).some(([terminalId, text]) => {
		if (text === "") return false;
		const agent = agents.get(terminalId);
		return agents.size === 0 || (agent !== undefined && agent.endedAt == null);
	});
}

interface ChatDraftsState {
	/** By workspace. */
	drafts: Readonly<Record<string, Drafts>>;
	typed: (workspaceId: string, terminalId: string, data: string) => void;
	/** What the agent's own box turned out to hold. */
	holds: (workspaceId: string, terminalId: string, text: string) => void;
}

export const useChatDraftsStore = create<ChatDraftsState>()((set) => {
	const change = (
		workspaceId: string,
		terminalId: string,
		next: (draft: string) => string,
	) =>
		set((state) => {
			const there = state.drafts[workspaceId];
			const before = there?.[terminalId] ?? "";
			const after = next(before);
			if (after === before) return state;
			return {
				drafts: {
					...state.drafts,
					[workspaceId]: { ...there, [terminalId]: after },
				},
			};
		});
	return {
		drafts: {},
		typed: (workspaceId, terminalId, data) =>
			change(workspaceId, terminalId, (draft) => draftAfter(draft, data)),
		holds: (workspaceId, terminalId, text) =>
			change(workspaceId, terminalId, () => text),
	};
});
