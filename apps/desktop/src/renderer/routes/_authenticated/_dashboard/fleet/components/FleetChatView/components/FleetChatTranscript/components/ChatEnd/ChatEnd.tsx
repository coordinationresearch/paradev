import { useMessageScrollerScrollable } from "@superset/chat-ui/MessageScroller";
import { useEffect } from "react";

/** Tells what is outside the scroller whether the chat is at its end. */
export function ChatEnd({ onAtEnd }: { onAtEnd: (isAtEnd: boolean) => void }) {
	const { end: hasMoreBelow } = useMessageScrollerScrollable();
	useEffect(() => {
		onAtEnd(!hasMoreBelow);
		return () => onAtEnd(true);
	}, [hasMoreBelow, onAtEnd]);
	return null;
}
