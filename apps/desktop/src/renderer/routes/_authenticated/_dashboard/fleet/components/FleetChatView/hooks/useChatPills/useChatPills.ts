import { useIsTabVisible } from "@superset/panes";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { placeInChat } from "../../../../utils/chatPlace";

type SlotRef = (element: HTMLElement | null) => void;

/** Has the workspace's pills over this chat's message box while the chat is on screen. Returns the refs for their slots. */
export function useChatPills(
	workspaceId: string,
	isActive: boolean,
	focusBox: () => unknown,
): { agentsRef: SlotRef; changesRef: SlotRef } {
	const isVisible = useIsTabVisible();
	const [agents, agentsRef] = useState<HTMLElement | null>(null);
	const [changes, changesRef] = useState<HTMLElement | null>(null);
	const isHere = useRef(false);
	useEffect(() => {
		isHere.current = isVisible && isActive;
	});
	const place = useMemo(
		() =>
			agents &&
			changes && {
				agents,
				changes,
				focusBox: () => {
					// An agent opened from the list has the keyboard by then.
					if (isHere.current) focusBox();
					return isHere.current;
				},
			},
		[agents, changes, focusBox],
	);
	useLayoutEffect(() => {
		if (place && isVisible) return placeInChat(workspaceId, place, isActive);
	}, [place, isVisible, isActive, workspaceId]);
	return { agentsRef, changesRef };
}
