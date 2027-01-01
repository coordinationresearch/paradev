import type { FleetAction } from "main/lib/fleet-actions";
import { type RefObject, useId, useLayoutEffect } from "react";
import {
	actionPlace,
	nextAction,
	useFleetActionsStore,
} from "../../../../utils/fleetActions";
import {
	drawingStrip,
	useOpenRowStripsStore,
} from "../../../../utils/openRowStrips";

/** A tab the user left is inert, and so is a closed sidebar. A center behind an expanded right pane hides its footer too. */
const isHidden = (surface: HTMLElement | null) =>
	surface
		?.closest('[inert], [data-pane-area="center"]')
		?.hasAttribute("inert") ?? false;

/**
 * What to open next in the workspace, when this strip is the place to draw it:
 * under the terminal whose session asked for it, or under another while that one
 * isn't on show. A strip comes and goes before the paint, so the row is drawn
 * once in every frame. The cards of what this terminal's own session prepared
 * are drawn once too, whichever strip has the row.
 */
export function useStripAction({
	hostId,
	workspaceId,
	terminalId,
	surfaceRef,
	isCovered,
}: {
	hostId: string | null;
	workspaceId: string;
	terminalId: string;
	surfaceRef: RefObject<HTMLElement | null>;
	/** The chat view is over the terminal, which makes the terminal's own box inert. */
	isCovered: boolean;
}): { action: FleetAction | null; hasCards: boolean } {
	const strip = useId();
	const place = hostId === null ? null : actionPlace(hostId, workspaceId);
	const items = useFleetActionsStore(({ actions }) =>
		place === null ? undefined : actions.get(place),
	);
	const action = items && nextAction(items);
	const hasAction = action !== undefined;
	useLayoutEffect(() => {
		if (!hasAction || place === null) return;
		const surface = isCovered
			? (surfaceRef.current?.parentElement ?? null)
			: surfaceRef.current;
		let leave: (() => void) | null = null;
		const update = () => {
			if (isHidden(surface)) {
				leave?.();
				leave = null;
			} else {
				leave ??= useOpenRowStripsStore
					.getState()
					.enter(place, { id: strip, terminal: terminalId });
			}
		};
		update();
		// `useIsTabVisible` hears of a switch only after its first paint.
		const switches = new MutationObserver(update);
		for (let box = surface; box; box = box.parentElement) {
			switches.observe(box, { attributeFilter: ["inert"] });
		}
		return () => {
			switches.disconnect();
			leave?.();
		};
	}, [hasAction, place, strip, terminalId, surfaceRef, isCovered]);
	const isDrawnHere = useOpenRowStripsStore(
		({ strips }) =>
			place !== null &&
			drawingStrip(strips.get(place), action?.terminal) === strip,
	);
	const hasCards = useOpenRowStripsStore(
		({ strips }) =>
			isCovered &&
			place !== null &&
			strips.get(place)?.find((other) => other.terminal === terminalId)?.id ===
				strip,
	);
	return { action: action && isDrawnHere ? action : null, hasCards };
}
