import type { CSSProperties, ReactNode } from "react";
import { LINGER_MS } from "../../utils/leavingRows";
import { useIsLeaving, useLeavingNow } from "../../utils/leavingRowsContext";
import {
	ShownStageProvider,
	useShownStage,
} from "../../utils/shownStageContext";

/**
 * A row kept in its old place says its new status, and fades until it goes
 * (`data-fleet-leaving` in globals.css). One whose place stays the same says
 * the status and doesn't fade.
 */
export function FleetLeavingRow({
	workspaceId,
	children,
}: {
	workspaceId: string;
	children: ReactNode;
}) {
	const now = useLeavingNow()?.spots.get(workspaceId);
	const isLeaving = useIsLeaving(workspaceId);
	const shownStage = useShownStage();
	const says = now && (shownStage !== null || isLeaving);
	return (
		<div
			className="contents"
			data-fleet-leaving={isLeaving || undefined}
			style={{ "--fleet-linger": `${LINGER_MS}ms` } as CSSProperties}
		>
			<ShownStageProvider value={says ? now.stage : shownStage}>
				{children}
			</ShownStageProvider>
		</div>
	);
}
