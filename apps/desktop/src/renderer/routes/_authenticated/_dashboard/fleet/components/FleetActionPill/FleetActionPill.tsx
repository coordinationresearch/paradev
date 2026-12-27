import { Button } from "@superset/ui/button";
import { Kbd, KbdGroup } from "@superset/ui/kbd";
import { toast } from "@superset/ui/sonner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useFleetActionsStore } from "../../utils/fleetActions";

/**
 * Opens what the session here prepared for a person, from the tab row. The
 * session's own reply says what it is, so the pill keeps that to its tooltip.
 * Nothing opens until a press or the launcher's ⌃⌥O, and the pill goes when
 * the session clears the action.
 */
export function FleetActionPill({ workspaceId }: { workspaceId: string }) {
	const action = useFleetActionsStore((state) =>
		state.actions.get(workspaceId),
	);
	// The launcher shows its own toast for an open that worked or failed.
	const ask = electronTrpc.window.askFleetLaunch.useMutation({
		onSuccess: (reply) => {
			if (reply === null) toast.error("The launcher didn't answer");
		},
		onError: () => toast.error("The launcher didn't answer"),
	});
	if (!action) return null;
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Button
					data-fleet-action=""
					size="xs"
					className="no-drag h-6 shrink-0 rounded-full pr-1.5 pl-2.5"
					disabled={ask.isPending}
					onClick={() =>
						ask.mutate({
							op: "open-action",
							hostId: action.hostId,
							workspace: workspaceId,
							id: action.id,
						})
					}
				>
					Open
					<KbdGroup className="gap-0.5">
						{["⌃", "⌥", "O"].map((key) => (
							<Kbd
								key={key}
								className="h-4 min-w-4 bg-primary-foreground/15 text-[10px] text-primary-foreground"
							>
								{key}
							</Kbd>
						))}
					</KbdGroup>
				</Button>
			</TooltipTrigger>
			<TooltipContent side="bottom">{action.label}</TooltipContent>
		</Tooltip>
	);
}
