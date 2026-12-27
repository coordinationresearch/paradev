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

/** Opens the four-session grid; the number is how many sessions wait on the user. */
export function FleetGridButton() {
	const { isShown, toggle } = useGridToggle();
	const waiting = useHostWorkspacesSelector(({ workspaces }) =>
		waitingCount(workspaces),
	);
	const label = isShown ? "Leave the grid" : "Four sessions at once";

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
						"no-drag w-auto min-w-7 gap-1 px-1.5",
						isShown && "bg-fill-selected text-foreground",
					)}
				>
					<LuLayoutGrid
						className="size-4 shrink-0"
						strokeWidth={HEADER_ICON_STROKE_WIDTH}
					/>
					{waiting > 0 && (
						<span className="text-xs tabular-nums">{waiting}</span>
					)}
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
