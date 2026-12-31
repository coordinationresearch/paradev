import { useLayoutEffect } from "react";
import { useWidth } from "../../hooks/useWidth";
import { SESSION_HEAD_MIN_WIDTH } from "../../utils/sessionHead";
import { useOfferSessionHead } from "./SessionHeadProvider";

/** The place for the session's name at the top of the chat in this pane. */
export function FleetSessionHeadSlot({ paneId }: { paneId: string }) {
	const setPlace = useOfferSessionHead(paneId);
	const [roomRef, width] = useWidth();
	const isWide = width >= SESSION_HEAD_MIN_WIDTH;
	const isNarrow = width > 0 && !isWide;
	useLayoutEffect(() => {
		if (!setPlace || !isNarrow) return;
		setPlace("title-bar");
		return () => setPlace(null);
	}, [setPlace, isNarrow]);
	return (
		<div
			ref={roomRef}
			className="pointer-events-none absolute inset-x-0 top-0 z-10"
		>
			{setPlace && isWide && <div ref={setPlace} />}
		</div>
	);
}
