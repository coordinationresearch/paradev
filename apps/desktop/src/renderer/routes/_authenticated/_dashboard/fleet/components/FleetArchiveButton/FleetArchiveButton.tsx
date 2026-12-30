import { useLingui } from "@lingui/react/macro";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { useEffect, useRef } from "react";
import { LuArchive } from "react-icons/lu";
import { HotkeyLabel } from "renderer/hotkeys";
import { useArchiveWorkspaceIntent } from "renderer/stores/archive-workspace-intent";

/** The phone's wait: a second click on the last session's button would archive this one. */
const ARMED_AFTER_MS = 900;

/** When one was last pressed. The next session's view may already be there, so its own time says nothing. */
let pressedAt = Number.NEGATIVE_INFINITY;

/** Archives the finished session the user reads, from the place Send has when there are words. */
export function FleetArchiveButton({
	workspaceId,
	isShown,
}: {
	workspaceId: string;
	isShown: boolean;
}) {
	const { t } = useLingui();
	const shownAt = useRef(0);
	useEffect(() => {
		if (isShown) shownAt.current = performance.now();
	}, [isShown]);
	const archive = () => {
		const now = performance.now();
		if (now - Math.max(shownAt.current, pressedAt) < ARMED_AFTER_MS) return;
		pressedAt = now;
		useArchiveWorkspaceIntent.getState().request({
			workspaceIds: [workspaceId],
			source: "workspace-menu",
		});
	};
	const label = t({ message: "Archive" });
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button
					type="button"
					aria-label={label}
					onClick={archive}
					className="flex size-6 items-center justify-center rounded-full bg-foreground/10 text-foreground/80 transition-[background-color,color,scale] duration-100 hover:bg-foreground/20 hover:text-foreground active:scale-[1.06]"
				>
					<LuArchive className="size-3.5" />
				</button>
			</TooltipTrigger>
			<TooltipContent side="top">
				<HotkeyLabel label={label} id="CLOSE_WORKSPACE" />
			</TooltipContent>
		</Tooltip>
	);
}
