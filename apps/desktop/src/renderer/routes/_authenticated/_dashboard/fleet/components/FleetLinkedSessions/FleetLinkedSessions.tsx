import { useLingui } from "@lingui/react/macro";
import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { cn } from "@superset/ui/utils";
import type { HostWorkspaceItem } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { useSessionLinks } from "../../hooks/useSessionLinks";
import { useWidth } from "../../hooks/useWidth";
import { linkedSessions } from "../../utils/sessionLinks";
import { FLEET_GLASS_CLASSNAME } from "../FleetChatBox";
import { LinkedSessionPill } from "./components/LinkedSessionPill";

const SHOWN = 2;
/** Two names, their projects, marks and times, and the number after them. */
const ROOM_FOR_ALL = 360;
/** One name that can be read, and the number after it. */
const ROOM_FOR_ONE = 120;

/** The open sessions this one was in touch with, over its message box. */
export function FleetLinkedSessions({
	workspaceId,
	isActive,
}: {
	workspaceId: string;
	isActive: boolean;
}) {
	const { t } = useLingui();
	const [ref, width] = useWidth();
	const links = useSessionLinks(workspaceId, isActive);
	const findWorkspace = useHostWorkspacesSelector(
		(value) => value.findWorkspace,
	);
	const sessions = linkedSessions(links, workspaceId)
		.map(findWorkspace)
		.filter(
			(session): session is HostWorkspaceItem =>
				session !== undefined && session.archivedAt == null,
		);
	if (sessions.length === 0) return null;
	const count =
		width === 0 || width >= ROOM_FOR_ALL ? SHOWN : width < ROOM_FOR_ONE ? 0 : 1;
	const shown = sessions.slice(0, count);
	const rest = sessions.slice(count);
	return (
		<nav
			ref={ref}
			aria-label={t({ message: "Linked sessions" })}
			className="@container/links flex min-w-0 flex-1 items-center gap-1.5 *:pointer-events-auto"
		>
			{shown.map((session) => (
				<LinkedSessionPill key={session.id} session={session} />
			))}
			{rest.length > 0 && (
				<Popover>
					<PopoverTrigger
						aria-label={t({ message: "More linked sessions" })}
						className={cn(
							"h-7 shrink-0 cursor-pointer rounded-full px-2.5 text-muted-foreground text-xs tabular-nums outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring",
							FLEET_GLASS_CLASSNAME,
						)}
					>
						+{rest.length}
					</PopoverTrigger>
					<PopoverContent
						align="start"
						side="top"
						onOpenAutoFocus={(event) => {
							// Focus on the first session would open its card over the others.
							event.preventDefault();
							if (event.currentTarget instanceof HTMLElement)
								event.currentTarget.focus();
						}}
						className="flex w-auto max-w-80 flex-col items-start gap-1.5 p-2"
					>
						{rest.map((session) => (
							<LinkedSessionPill key={session.id} session={session} />
						))}
					</PopoverContent>
				</Popover>
			)}
		</nav>
	);
}
