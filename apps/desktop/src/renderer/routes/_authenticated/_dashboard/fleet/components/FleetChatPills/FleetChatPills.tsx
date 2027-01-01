import { cn } from "@superset/ui/utils";
import type { Ref } from "react";
import {
	FLEET_CHAT_BOX_START_CLASSNAME,
	FLEET_CHAT_WIDTH_CLASSNAME,
} from "../FleetChatBox";
import { FleetLinkedSessions } from "../FleetLinkedSessions";

/** The row over the chat's message box: the way back to an item, the agents, and the linked sessions. */
export function FleetChatPills({
	rowRef,
	itemRef,
	agentsRef,
	workspaceId,
	isActive,
}: {
	rowRef?: Ref<HTMLDivElement>;
	itemRef: Ref<HTMLDivElement>;
	agentsRef: Ref<HTMLDivElement>;
	workspaceId: string;
	isActive: boolean;
}) {
	return (
		<div
			ref={rowRef}
			className={cn(
				"pointer-events-none! flex w-full shrink-0 not-has-[button]:hidden",
				FLEET_CHAT_WIDTH_CLASSNAME,
				FLEET_CHAT_BOX_START_CLASSNAME,
			)}
		>
			{/* What the first pill opens is as wide as this. */}
			<div className="relative flex min-w-0 flex-1 items-center gap-1.5">
				{/* It leaves half the row, or only what one linked session needs when no agents are there. */}
				<div
					ref={itemRef}
					className="pointer-events-auto min-w-0 empty:hidden [&:has(~*_button)]:max-w-1/2 [&:has(~*>:empty:first-child~*_button)]:max-w-[max(50%,100%-12rem)]"
				/>
				<div className="@container/over-box flex min-w-0 flex-1 items-center gap-1.5 not-has-[button]:hidden">
					<div
						ref={agentsRef}
						className="pointer-events-auto shrink-0 empty:hidden"
					/>
					<FleetLinkedSessions workspaceId={workspaceId} isActive={isActive} />
				</div>
			</div>
		</div>
	);
}
