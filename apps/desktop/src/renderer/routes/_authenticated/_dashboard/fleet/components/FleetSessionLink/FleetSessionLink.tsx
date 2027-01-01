import {
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@superset/ui/hover-card";
import { type ReactNode, useState } from "react";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { FleetSessionPeek } from "./components/FleetSessionPeek";

const OPEN_DELAY_MS = 400;
const CLOSE_DELAY_MS = 100;

/** A link to a session, with what the session says now on a card over it. */
export function FleetSessionLink({
	workspaceId,
	children,
}: {
	workspaceId: string;
	children: ReactNode;
}) {
	const workspace = useHostWorkspacesSelector(({ findWorkspace }) =>
		findWorkspace(workspaceId),
	);
	const [open, setOpen] = useState(false);
	if (!workspace) return children;
	return (
		<HoverCard
			closeDelay={CLOSE_DELAY_MS}
			onOpenChange={setOpen}
			open={open}
			openDelay={OPEN_DELAY_MS}
		>
			<HoverCardTrigger
				asChild
				onClick={() => setOpen(false)}
				onContextMenu={() => setOpen(false)}
			>
				{children}
			</HoverCardTrigger>
			<HoverCardContent
				align="start"
				className="w-80 max-w-[calc(100vw-2rem)] p-3"
				data-fleet-session-peek=""
				side="top"
				sideOffset={6}
			>
				<FleetSessionPeek workspace={workspace} />
			</HoverCardContent>
		</HoverCard>
	);
}
