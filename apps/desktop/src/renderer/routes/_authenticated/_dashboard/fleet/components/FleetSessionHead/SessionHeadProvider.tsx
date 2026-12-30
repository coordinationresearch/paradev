import type { WorkspaceStore } from "@superset/panes";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";
import type { TerminalAgentBinding } from "renderer/hooks/host-service/useTerminalAgentBindings";
import type {
	PaneViewerData,
	TerminalPaneData,
} from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import { lonePaneId } from "../../utils/sessionHead";
import { hasChatView, shownIn, useIsChatView } from "../../utils/terminalView";
import { tidyRules } from "../../utils/tidyRules";

/** The longest the name waits for a chat to show. */
const LONGEST_WAIT_MS = 1500;

/** In the chat, or in the title bar over a chat too narrow for it. Null while no chat shows. */
type NamePlace = HTMLElement | "title-bar" | null;

interface SessionHead {
	paneId: string | null;
	terminalId: string | null;
	place: NamePlace;
	setPlace: (place: NamePlace) => void;
}

const SessionHeadContext = createContext<SessionHead>({
	paneId: null,
	terminalId: null,
	place: null,
	setPlace: () => {},
});

/**
 * Around the center panes and their title bar. A session alone in there that
 * shows its chat has its name at the chat's top, not in the title bar. The
 * setup tab a new session opens with doesn't count while it's behind.
 */
export function SessionHeadProvider({
	store,
	children,
}: {
	store: StoreApi<WorkspaceStore<PaneViewerData>>;
	children: ReactNode;
}) {
	const paneId = useStore(store, (state) =>
		lonePaneId(state, tidyRules().setupTab),
	);
	const terminalId = useStore(store, ({ tabs }) => {
		const pane = paneId
			? tabs.find(({ panes }) => paneId in panes)?.panes[paneId]
			: undefined;
		return pane?.kind === "terminal"
			? (pane.data as TerminalPaneData).terminalId
			: null;
	});
	const [place, setPlace] = useState<NamePlace>(null);
	const head = useMemo(
		() => ({ paneId, terminalId, place, setPlace }),
		[paneId, terminalId, place],
	);
	return <SessionHeadContext value={head}>{children}</SessionHeadContext>;
}

/** Where the session's name goes at the top of its chat, or null when it goes in the title bar. */
export function useSessionHeadSlot(): HTMLElement | null {
	const { place } = useContext(SessionHeadContext);
	return place === "title-bar" ? null : place;
}

/** The terminal of the session alone in the pane area, if one is. */
export function useSessionHeadTerminal(): string | null {
	return useContext(SessionHeadContext).terminalId;
}

/**
 * Whether a chat should show here in a moment, so the name's place isn't known
 * yet. `agents` is undefined until the session's Mac says what its terminals run.
 */
export function useIsNamePlaceUnsure(
	agents: ReadonlyMap<string, TerminalAgentBinding> | undefined,
): boolean {
	const { paneId, terminalId, place } = useContext(SessionHeadContext);
	const shown = shownIn(paneId ?? "", terminalId ?? "");
	const isChatChosen = useIsChatView(shown);
	const isUnsure =
		terminalId !== null &&
		isChatChosen &&
		place === null &&
		(!agents || hasChatView(agents.get(terminalId)));
	const [waitedFor, setWaitedFor] = useState<string | null>(null);
	useEffect(() => {
		if (!isUnsure) return;
		const timer = setTimeout(() => setWaitedFor(shown), LONGEST_WAIT_MS);
		return () => clearTimeout(timer);
	}, [isUnsure, shown]);
	return isUnsure && waitedFor !== shown;
}

/** Whether this pane's chat has the session's name at its top. */
export function useHasSessionHead(paneId: string): boolean {
	const head = useContext(SessionHeadContext);
	return (
		head.paneId === paneId && head.place !== null && head.place !== "title-bar"
	);
}

/** For the chat in this pane: says where the name goes, or null when it isn't alone. */
export function useOfferSessionHead(paneId: string) {
	const head = useContext(SessionHeadContext);
	return head.paneId === paneId ? head.setPlace : null;
}
