import { cn } from "@superset/ui/utils";
import type { Ref } from "react";
import {
	FLEET_CHAT_BOX_START_CLASSNAME,
	FLEET_CHAT_WIDTH_CLASSNAME,
} from "../FleetChatBox";
import { FleetLinkedSessions } from "../FleetLinkedSessions";
import { FleetMarkMenu } from "../FleetMarkMenu";

/** The row over the chat's message box: the way back to an item, the agents, the changes, the linked sessions, and the session's mark at its end. */
export function FleetChatPills({
	rowRef,
	itemRef,
	agentsRef,
	changesRef,
	workspaceId,
	isActive,
	onMarkClosed,
}: {
	rowRef?: Ref<HTMLDivElement>;
	itemRef: Ref<HTMLDivElement>;
	agentsRef: Ref<HTMLDivElement>;
	changesRef: Ref<HTMLDivElement>;
	workspaceId: string;
	isActive: boolean;
	onMarkClosed?: () => void;
}) {
	return (
		<div
			ref={rowRef}
			className={cn(
				"@container/pills pointer-events-none! flex w-full shrink-0 not-has-[button]:hidden",
				FLEET_CHAT_WIDTH_CLASSNAME,
				FLEET_CHAT_BOX_START_CLASSNAME,
			)}
		>
			{/* What the first pill opens is as wide as this. */}
			<div className="relative flex min-w-0 flex-1 items-center gap-1.5">
				<div className="flex min-w-0 flex-1 items-center gap-1.5 not-has-[button]:hidden">
					{/* It leaves half the row, or only what one linked session or the changes need when nothing else is there. In a tiny chat the agents and what follows them come first. */}
					<div
						ref={itemRef}
						className="pointer-events-auto min-w-0 empty:hidden [&:has(~*_button)]:max-w-1/2 [&:has(~*>:not(:empty):first-child~:is(nav,:not(:empty)))]:max-w-[min(50%,100%-6.75rem)] [&:has(~*>:empty:first-child+:is(:empty,:last-child)):has(~*_button)]:max-w-[max(50%,100%-12rem)]"
					/>
					<div className="@container/over-box flex min-w-0 flex-1 items-center gap-1.5 not-has-[button]:hidden">
						<div
							ref={agentsRef}
							className="pointer-events-auto shrink-0 empty:hidden"
						/>
						{/* With every other pill in a tiny chat there is no room for it. The workspace menu still has Changes. */}
						<div
							ref={changesRef}
							className="pointer-events-auto shrink-0 empty:hidden @max-[10rem]/over-box:[:not(:empty)+&:has(+nav)]:hidden"
						/>
						<FleetLinkedSessions
							workspaceId={workspaceId}
							isActive={isActive}
						/>
					</div>
				</div>
				<FleetMarkMenu workspaceId={workspaceId} onClosed={onMarkClosed} />
			</div>
		</div>
	);
}
