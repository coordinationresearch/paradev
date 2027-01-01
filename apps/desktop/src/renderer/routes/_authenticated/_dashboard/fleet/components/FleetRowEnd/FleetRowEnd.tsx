import type { ReactNode } from "react";

/**
 * What a session ends in wherever the desktop app names it: its time, then its
 * stage, as in the iPhone's lists. The one place that sets their order.
 */
export function FleetRowEnd({
	time,
	stage,
}: {
	time?: ReactNode;
	stage: ReactNode;
}) {
	return (
		<>
			{time}
			{stage}
		</>
	);
}
