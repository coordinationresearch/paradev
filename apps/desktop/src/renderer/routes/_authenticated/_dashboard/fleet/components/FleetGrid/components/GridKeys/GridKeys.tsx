import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { LuCircleHelp } from "react-icons/lu";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { FleetKeys } from "../../../FleetKeys";

/** The last character keeps ↩ from drawing as an emoji. */
const RETURN = "↩\uFE0E";

/** The grid's keys, behind a "?". */
export function GridKeys({ onClose }: { onClose: () => void }) {
	const swapKeys = useHotkeyDisplay("OPEN_COMMAND_PALETTE").text;
	const keys = [
		[`⌥${RETURN}`, "Send the recommended answer"],
		["⌘Z", "Take it back"],
		["⌘⇧X", "Skip"],
		["⌘2–4", "Switch to that one"],
		[swapKeys, "Switch to any session"],
		["⌘L", "Show or hide its page"],
		[`⌘${RETURN}`, "Open it full size"],
		["⌘⇧F", "Close the grid"],
	];
	return (
		<Popover>
			<PopoverTrigger asChild>
				<button
					type="button"
					aria-label="Keys"
					className="no-drag flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground"
				>
					<LuCircleHelp className="size-4" strokeWidth={1.5} />
				</button>
			</PopoverTrigger>
			<PopoverContent
				align="end"
				className="w-auto p-3"
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					onClose();
				}}
			>
				<dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-[13px]">
					{keys.map(([chord, does]) => (
						<div key={does} className="contents">
							<dt className="flex">
								<FleetKeys keys={chord ?? ""} />
							</dt>
							<dd>{does}</dd>
						</div>
					))}
				</dl>
			</PopoverContent>
		</Popover>
	);
}
