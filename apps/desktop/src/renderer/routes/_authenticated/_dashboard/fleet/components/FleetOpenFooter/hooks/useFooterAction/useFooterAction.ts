import type { FleetAction } from "main/lib/fleet-actions";
import { useLayoutEffect, useState } from "react";
import {
	actionPlace,
	nextAction,
	preparedIn,
	useFleetActionsStore,
} from "../../../../utils/fleetActions";
import { useOpenRowStripsStore } from "../../../../utils/openRowStrips";

/** Long enough for a terminal to attach as its workspace opens. */
const STRIP_WAIT_MS = 500;

/**
 * What to open next in the workspace, when no strip draws it. As the
 * workspace opens or gets its action, its terminals have a moment to attach:
 * the footer resizes the panes above it, and would only flash. Once
 * the row was on show, the footer has it whenever no strip does.
 */
export function useFooterAction({
	id,
	hostId,
}: {
	id: string;
	hostId: string | null;
}): FleetAction | null {
	// A cloud workspace has its own ID for a host until its box answers.
	const knownHost = hostId === id ? null : hostId;
	const items = useFleetActionsStore(({ actions }) =>
		preparedIn(actions, knownHost, id),
	);
	const action = items && nextAction(items);
	const place = action && actionPlace(action.hostId, action.workspaceId);
	const isInStrip = useOpenRowStripsStore(
		({ strips }) => place !== undefined && strips.has(place),
	);
	const [shownPlace, setShownPlace] = useState<string>();
	const isWaiting = action !== undefined && !isInStrip && shownPlace !== place;
	useLayoutEffect(() => {
		if (!isWaiting) {
			setShownPlace(place);
			return;
		}
		const timer = setTimeout(() => setShownPlace(place), STRIP_WAIT_MS);
		return () => clearTimeout(timer);
	}, [isWaiting, place]);
	if (!action || isInStrip || isWaiting) return null;
	return action;
}
