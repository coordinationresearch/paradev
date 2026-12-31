import { pressesReturn } from "renderer/lib/terminal/terminal-typed-keys";
import { create } from "zustand";

const ESC = "\x1b";
const CTRL_C = "\x03";
const CTRL_U = "\x15";
const PASTE = new RegExp(`${ESC}\\[20[01]~`, "g");
const DELETE_WORD = new RegExp(`${ESC}\\x7f|\\x17`);
// Plain, or in the kitty protocol.
const CLEAR = new RegExp(`${CTRL_C}|${CTRL_U}|${ESC}\\[(?:99|117);5u`);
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
	for (const char of typed.replace(SEQUENCE, "")) {
		if (char === "\x7f") next = next.slice(0, -1);
		else if (char >= " ") next += char;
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
}

export const useChatDraftsStore = create<ChatDraftsState>()((set) => ({
	drafts: {},
	typed: (workspaceId, terminalId, data) =>
		set((state) => {
			const there = state.drafts[workspaceId];
			const before = there?.[terminalId] ?? "";
			const after = draftAfter(before, data);
			if (after === before) return state;
			return {
				drafts: {
					...state.drafts,
					[workspaceId]: { ...there, [terminalId]: after },
				},
			};
		}),
}));
