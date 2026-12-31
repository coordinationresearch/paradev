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
	relaunch: { state, changes, reason },
	onRelaunch,
}: {
	relaunch: FleetRelaunch;
	onRelaunch: () => void;
}) {
	const canAsk = state === "pending" || state === "refused";
	const what = !changes
		? "New build"
		: changes === 1
			? "1 change"
			: `${changes} changes`;
	const [label, detail, next] = {
		pending: [
			`${what} waiting`,
			"Click to relaunch.",
			"Sessions keep running.",
		],
		asked: ["Relaunching…", `${what} going in.`],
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
						state === "pending" && changes && "w-auto gap-1 px-1.5",
						state === "asked" && "cursor-default hover:bg-transparent",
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
							className={cn("size-4", state === "pending" && "text-[#e07850]")}
							strokeWidth={HEADER_ICON_STROKE_WIDTH}
						/>
					)}
					{state === "pending" && changes && (
						<span className="text-xs tabular-nums">{changes}</span>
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
