import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { HiMiniPlus } from "react-icons/hi2";
import { FLEET_NEW_SLOT } from "../../../../../../utils/sidebarLayout";

/** The "+" on a project's row in By project, before its counts and shown with them. */
export function FleetNewInProject({
	label,
	projectName,
	onPress,
}: {
	label: string;
	projectName: string;
	onPress: () => void;
}) {
	return (
		<span data-fleet-new="" className={cn(FLEET_NEW_SLOT, "-mr-1")}>
			<Tooltip delayDuration={500}>
				<TooltipTrigger asChild>
					<button
						type="button"
						aria-label={`${label} in ${projectName}`}
						// Closing the launcher then puts the user back where the user was typing.
						onMouseDown={(event) => event.preventDefault()}
						onClick={(event) => {
							event.stopPropagation();
							onPress();
						}}
						onKeyDown={(event) => event.stopPropagation()}
						className="flex size-5 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-fill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
					>
						<HiMiniPlus className="size-4 text-muted-foreground" />
					</button>
				</TooltipTrigger>
				<TooltipContent side="bottom">{label}</TooltipContent>
			</Tooltip>
		</span>
	);
}
