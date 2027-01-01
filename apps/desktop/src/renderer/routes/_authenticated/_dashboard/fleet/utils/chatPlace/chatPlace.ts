import { create } from "zustand";

/** The spots over a chat's message box for the workspace's pills. */
export type ChatPlace = {
	agents: HTMLElement;
	changes: HTMLElement;
	/** Puts the keyboard in that chat's message box, when it is the chat the user is in. */
	focusBox: () => boolean;
};

const NONE: readonly ChatPlace[] = [];

/** Each workspace's chats on screen. The last one has the pills, and with none they are in the top bar. */
const useChatPlacesStore = create<
	Record<string, readonly ChatPlace[] | undefined>
>()(() => ({}));

/** The chat the user is in takes the pills from the others beside it. Returns what takes the place away. */
export function placeInChat(
	workspaceId: string,
	place: ChatPlace,
	isActive: boolean,
): () => void {
	const change = (to: (others: readonly ChatPlace[]) => readonly ChatPlace[]) =>
		useChatPlacesStore.setState((places) => ({
			[workspaceId]: to(
				(places[workspaceId] ?? NONE).filter((other) => other !== place),
			),
		}));
	change((others) => (isActive ? [...others, place] : [place, ...others]));
	return () => change((others) => others);
}

export const useChatPlace = (workspaceId: string): ChatPlace | null =>
	useChatPlacesStore((places) => places[workspaceId]?.at(-1) ?? null);
