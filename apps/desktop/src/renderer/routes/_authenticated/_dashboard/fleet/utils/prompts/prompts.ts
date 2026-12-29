import {
	draftFromKeys,
	interruptOf,
} from "renderer/lib/terminal/terminal-typed-keys";
import { create } from "zustand";

const ESC = "\x1b";
/** Letting go of a key, in the kitty protocol. */
const RELEASE = new RegExp(`^${ESC}\\[[\\d;]*:3[A-Za-z~]$`);
/** After these, Return may pick from a menu or start a new line. */
const KEEPS_RETURN = /^[@$/]|\\$/;

export interface Prompt {
	/** Known for sure. Any other key than a Return or ⌃C may have put text there. */
	isEmpty: boolean;
	/** What the user typed last, back to a space. */
	word: string;
	/** ⌃C came last. The first one may only stop the agent. */
	isStopped?: true;
}

/** An agent's prompt after a key or a paste. Undefined is one nobody knows. */
export function promptAfter(prompt: Prompt | undefined, data: string): Prompt {
	const { isEmpty = false, word = "", isStopped } = prompt ?? {};
	if (RELEASE.test(data)) return { isEmpty, word, isStopped };
	if (interruptOf(data) === "ctrl-c") {
		return { isEmpty: isStopped === true, word: "", isStopped: true };
	}
	const { text, sends } = draftFromKeys(data);
	const last = /\S*$/.exec(word + text)?.[0] ?? "";
	return sends
		? { isEmpty: !KEEPS_RETURN.test(last), word: "" }
		: { isEmpty: false, word: last };
}

interface PromptsState {
	/** By `askPlace`. */
	prompts: ReadonlyMap<string, Prompt>;
	typed: (place: string, data: string) => void;
	/** Something else may have written there. */
	forget: (place: string) => void;
}

/**
 * Whether each terminal's prompt is empty, for ⌥↩ to send a message to a
 * person. Unlike a draft in `fleetAsks` it never gets old: ⌥↩ in a prompt the user
 * left is still a new line.
 */
export const usePromptsStore = create<PromptsState>((set) => ({
	prompts: new Map(),
	typed: (place, data) =>
		set(({ prompts }) => ({
			prompts: new Map(prompts).set(
				place,
				promptAfter(prompts.get(place), data),
			),
		})),
	forget: (place) =>
		set((state) => {
			if (!state.prompts.has(place)) return state;
			const prompts = new Map(state.prompts);
			prompts.delete(place);
			return { prompts };
		}),
}));

export const isPromptEmpty = (
	{ prompts }: Pick<PromptsState, "prompts">,
	place: string | null,
) => place !== null && prompts.get(place)?.isEmpty === true;
