import type { WorkspaceStore } from "@superset/panes";
import { useRef } from "react";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { StoreApi } from "zustand/vanilla";
import { useAim } from "../../hooks/useAim";
import { useOpenList } from "../../hooks/useOpenList";
import { useWordsPress } from "../../hooks/useWordsPress";
import { drawnRow } from "../../utils/drawnRow";
import { actionPlace } from "../../utils/fleetActions";
import { paneArea } from "../../utils/paneArea";
import { FleetOpenRow } from "../FleetOpenRow";
import { useFooterAction } from "./hooks/useFooterAction";

/**
 * The Open row across the bottom of a workspace, for when no terminal on show
 * has a line for it: a chat, a page, a held pane.
 */
export function FleetOpenFooter({
	workspace,
	store,
}: {
	/** Its Mac is null while the page doesn't know it. */
	workspace: { id: string; hostId: string | null };
	store: StoreApi<WorkspaceStore<PaneViewerData>>;
}) {
	const action = useFooterAction(workspace);
	const place = action && actionPlace(action.hostId, action.workspaceId);
	const list = useOpenList(place);
	const isAimed = useAim(drawnRow(action, list));
	const words = useWordsPress();
	const boxRef = useRef<HTMLDivElement>(null);
	if (!action) return null;
	const focusPane = () => {
		const active = store.getState().getActivePane();
		if (active) store.getState().focusPane(active.pane.id);
	};
	return (
		<div data-fleet-open-footer="" className="shrink-0 px-2 pb-2">
			<div ref={boxRef}>
				<FleetOpenRow
					// A press that began on another Mac's row isn't for this one.
					key={place}
					action={action}
					list={list}
					isAimed={isAimed}
					isTerminal={(target) =>
						target.closest(".xterm") !== null &&
						paneArea(target) === paneArea(boxRef.current)
					}
					findPane={() => boxRef.current?.closest("[data-pane-area]")}
					onSendWords={(key, at) => words.send(key, { at })}
					onCloseWords={words.close}
					onReturnFocus={focusPane}
				/>
			</div>
		</div>
	);
}
