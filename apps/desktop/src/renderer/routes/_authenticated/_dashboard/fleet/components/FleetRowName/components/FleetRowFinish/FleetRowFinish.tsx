import { useNow } from "renderer/hooks/useNow";
import { finishMinutes } from "../../../../utils/orderSidebar";
import { finishIn } from "../../../../utils/stageTime";

const REDRAW_MS = 15_000;

/** When a run ends, "· done in ~50m", with the hook's "done ~7:00" on hover. */
export function FleetRowFinish({
	tag,
	finish,
}: {
	tag: string;
	finish: string;
}) {
	const now = useNow(REDRAW_MS);
	const words = finishIn(finishMinutes(tag, now.getTime()));
	if (!words) return null;
	return (
		<span
			data-fleet-finish=""
			title={finish}
			className="ml-1 flex h-[18px] shrink-0 items-center whitespace-nowrap text-muted-foreground tabular-nums"
		>
			{`· ${words}`}
		</span>
	);
}
