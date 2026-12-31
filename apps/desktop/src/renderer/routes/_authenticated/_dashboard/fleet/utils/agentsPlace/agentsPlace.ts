import { create } from "zustand";

/** The spot over a chat's message box for the count of agents. */
export type AgentsPlace = {
	element: HTMLElement;
	/** Puts the keyboard in that chat's message box, when it is the chat the user is in. */
	focusBox: () => boolean;
};

const NONE: readonly AgentsPlace[] = [];

/** Each workspace's chats on screen. The last one has the count, and with none it is in the top bar. */
const useAgentsPlacesStore = create<
	Record<string, readonly AgentsPlace[] | undefined>
>()(() => ({}));

/** The chat the user is in takes the count from the others beside it. Returns what takes the place away. */
export function placeAgents(
	workspaceId: string,
	place: AgentsPlace,
	isActive: boolean,
): () => void {
	const change = (
		to: (others: readonly AgentsPlace[]) => readonly AgentsPlace[],
	) =>
		useAgentsPlacesStore.setState((places) => ({
			[workspaceId]: to(
				(places[workspaceId] ?? NONE).filter((other) => other !== place),
			),
		}));
	change((others) => (isActive ? [...others, place] : [place, ...others]));
	return () => change((others) => others);
}

export const useAgentsPlace = (workspaceId: string): AgentsPlace | null =>
	useAgentsPlacesStore((places) => places[workspaceId]?.at(-1) ?? null);
