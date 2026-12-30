import { useEffect, useState } from "react";

/** The longest a stage takes to change after a message. Five seconds is usual. */
const STAGE_LAG_MS = 15_000;

/**
 * Whether the stage on screen may be from before the user's latest message. A session
 * the user answers stays in Done for some seconds after it has the message, until
 * its Mac says it's running. A turn can also end where it began, so this ends
 * by itself too.
 */
export function useStageLag(sentAt: number | null, isFinished: boolean) {
	const [caughtUpTo, setCaughtUpTo] = useState<number | null>(null);
	useEffect(() => {
		if (sentAt === null) return;
		const caughtUp = () => setCaughtUpTo(sentAt);
		if (!isFinished) return caughtUp();
		const timer = setTimeout(
			caughtUp,
			Math.max(0, sentAt + STAGE_LAG_MS - Date.now()),
		);
		return () => clearTimeout(timer);
	}, [sentAt, isFinished]);
	return sentAt !== null && sentAt !== caughtUpTo;
}
