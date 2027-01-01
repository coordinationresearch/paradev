import {
	createContext,
	useContext,
	useEffectEvent,
	useLayoutEffect,
} from "react";
import type { WaitingMessage } from "shared/types/waiting-messages";

/** The message that waits for an agent whose Mac doesn't answer. */
export interface WaitingBox {
	message: WaitingMessage;
	hostName: string | null;
	/** The pane shows the live session, so it goes at once. */
	isLive: boolean;
	/** It's on this Mac's disk, so a restart keeps it. */
	isKept: boolean;
	/** Its Mac answers, but takes no waiting messages until its app updates. */
	isOlderMac: boolean;
	/** Sends the one that was held, as it is on screen. */
	sendAgain: () => void;
	/** Its words, out of the queue. Null once it's on its way. */
	takeBack: () => Promise<string | null>;
	discard: () => void;
}

/** The message box of a view in the pane. */
export interface OwnBox {
	focus: () => void;
	addText: (text: string) => void;
}

const WaitingBoxContext = createContext<{
	box: WaitingBox | null;
	/** Until the function it returns is called, the pane draws no box of its own. */
	takeOver: (own: OwnBox) => () => void;
}>({ box: null, takeOver: () => () => {} });

export const WaitingBoxProvider = WaitingBoxContext.Provider;

/** For a view with a message box of its own, which then shows what waits too. */
export function useWaitingBox(own: OwnBox): WaitingBox | null {
	const { box, takeOver } = useContext(WaitingBoxContext);
	const focus = useEffectEvent(own.focus);
	const addText = useEffectEvent(own.addText);
	useLayoutEffect(
		() =>
			takeOver({
				focus: () => focus(),
				addText: (text) => addText(text),
			}),
		[takeOver],
	);
	return box;
}
