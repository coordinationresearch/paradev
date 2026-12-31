import { useIsTabVisible } from "@superset/panes";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { placeAgents } from "../../../../utils/agentsPlace";

/** Has the count of agents over this chat's message box while the chat is on screen. Returns the ref for its element. */
export function usePlaceAgents(
	workspaceId: string,
	isActive: boolean,
	focusBox: () => unknown,
): (element: HTMLElement | null) => void {
	const isVisible = useIsTabVisible();
	const [element, setElement] = useState<HTMLElement | null>(null);
	const isHere = useRef(false);
	useEffect(() => {
		isHere.current = isVisible && isActive;
	});
	const place = useMemo(
		() =>
			element && {
				element,
				focusBox: () => {
					// An agent opened from the list has the keyboard by then.
					if (isHere.current) focusBox();
					return isHere.current;
				},
			},
		[element, focusBox],
	);
	useLayoutEffect(() => {
		if (place && isVisible) return placeAgents(workspaceId, place, isActive);
	}, [place, isVisible, isActive, workspaceId]);
	return setElement;
}
