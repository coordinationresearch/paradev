import { SpinningIcon } from "@superset/ui/atoms/SpinningIcon";
import {
	HEADER_ICON_BUTTON_CLASS,
	HEADER_ICON_STROKE_WIDTH,
} from "@superset/ui/lib/header-controls";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import type { FleetRelaunch } from "main/lib/fleet-relaunch";
import { LuLoaderCircle, LuRotateCw } from "react-icons/lu";

/** Its orange is fixed: a custom theme can have a near-white `highlight`. */
export function RelaunchButton({
	relaunch: { state, version, reason },
	onRelaunch,
}: {
	relaunch: FleetRelaunch;
	onRelaunch: () => void;
}) {
	const canAsk = state === "pending" || state === "refused";
	const [label, detail, next] = {
		pending: [
			"Relaunch pending",
			`Click to relaunch into the new ${version} build.`,
			"Sessions keep running.",
		],
		asked: ["Relaunching…", `Installing the new ${version} build.`],
		refused: ["Couldn't relaunch", `${reason}.`, "Click to try again."],
		dropped: ["Couldn't relaunch", `${reason}.`, "The next build shows here."],
	}[state];

	return (
		<Tooltip delayDuration={300}>
			<TooltipTrigger asChild>
				<button
					type="button"
					onClick={canAsk ? onRelaunch : undefined}
					aria-label={label}
					aria-disabled={!canAsk}
					className={cn(
						HEADER_ICON_BUTTON_CLASS,
						"no-drag",
						(state === "pending" || state === "asked") &&
							"bg-[#e07850] text-[#151110] hover:text-[#151110]",
						state === "pending" && "hover:bg-[#f08a62]",
						state === "asked" && "cursor-default hover:bg-[#e07850]",
						(state === "refused" || state === "dropped") &&
							"text-destructive hover:text-destructive",
						state === "dropped" && "cursor-default hover:bg-transparent",
					)}
				>
					{state === "asked" ? (
						<SpinningIcon
							icon={LuLoaderCircle}
							strokeWidth={HEADER_ICON_STROKE_WIDTH}
							className="size-4 animate-spin"
						/>
					) : (
						<LuRotateCw
							className="size-4"
							strokeWidth={HEADER_ICON_STROKE_WIDTH}
						/>
					)}
				</button>
			</TooltipTrigger>
			<TooltipContent side="bottom" className="max-w-64">
				<p className="font-semibold text-foreground">{label}</p>
				<p>{detail}</p>
				{next && <p>{next}</p>}
			</TooltipContent>
		</Tooltip>
	);
}
