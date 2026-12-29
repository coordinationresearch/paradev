import { useCommandHeldStore } from "../../utils/commandHeld";
import type { QueueItem } from "../../utils/queue";
import { FleetTypeMark } from "../FleetTypeMark";

/** What kind of session it is, and its ⌘ number in that place while the user holds ⌘, as in the sidebar. */
export function FleetGridMark({
	slot,
	item,
}: {
	slot: number;
	item: QueueItem;
}) {
	const isHeld = useCommandHeldStore((state) => state.isHeld);
	return (
		<span className="flex w-4 shrink-0 justify-center">
			{isHeld ? (
				<span
					data-fleet-number={slot + 1}
					className="flex items-center gap-0.5 whitespace-nowrap font-bold font-mono text-[14px] leading-none tabular-nums"
				>
					<span className="font-normal text-[11px] opacity-50">⌘</span>
					{slot + 1}
				</span>
			) : (
				<FleetTypeMark workspace={item} />
			)}
		</span>
	);
}
