import { Kbd, KbdGroup } from "@superset/ui/kbd";
import {
	HEADER_ICON_BUTTON_CLASS,
	HEADER_ICON_STROKE_WIDTH,
} from "@superset/ui/lib/header-controls";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { LuLayoutGrid } from "react-icons/lu";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { useGridToggle } from "../../hooks/useGridToggle";
import { waitingCount } from "../../utils/queue";

/** Opens the grid. FleetBrand shows how many sessions wait on the user. */
export function FleetGridButton() {
	const { isShown, toggle } = useGridToggle();
	const waiting = useHostWorkspacesSelector(({ workspaces }) =>
		waitingCount(workspaces),
	);
	const label = isShown ? "Leave the grid" : "What needs you next";

	return (
		<Tooltip delayDuration={1000}>
			<TooltipTrigger asChild>
				<button
					type="button"
					onClick={toggle}
					aria-label={`${label}, ${waiting} waiting on you`}
					aria-pressed={isShown}
					className={cn(
						HEADER_ICON_BUTTON_CLASS,
						"no-drag",
						isShown && "bg-fill-selected text-foreground",
					)}
				>
					<LuLayoutGrid
						className="size-4"
						strokeWidth={HEADER_ICON_STROKE_WIDTH}
					/>
				</button>
			</TooltipTrigger>
			<TooltipContent side="bottom">
				<span className="flex items-center gap-2">
					{label}
					<KbdGroup>
						<Kbd>⌘</Kbd>
						<Kbd>⇧</Kbd>
						<Kbd>F</Kbd>
					</KbdGroup>
				</span>
			</TooltipContent>
		</Tooltip>
	);
}
