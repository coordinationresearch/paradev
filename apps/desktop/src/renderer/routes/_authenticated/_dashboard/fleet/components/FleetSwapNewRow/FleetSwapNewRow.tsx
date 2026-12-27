import { CommandItem } from "@superset/ui/command";
import { LuPlus } from "react-icons/lu";
import { useFrameStackStore } from "renderer/commandPalette/core/frames";
import { KeyCaps } from "renderer/commandPalette/ui/KeyCaps";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { newInTile } from "../../utils/gridSwap";

/** The palette's row that starts a session in the tile it fills. */
export function FleetSwapNewRow({ slot }: { slot: number }) {
	const setOpen = useFrameStackStore((state) => state.setOpen);
	const { keys } = useHotkeyDisplay("NEW_WORKSPACE");
	return (
		<CommandItem
			value="fleet.new-in-tile"
			onSelect={() => {
				setOpen(false);
				newInTile();
			}}
			className="gap-2.5 text-[13px]"
		>
			<span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
				<LuPlus className="size-4" />
			</span>
			<span className="min-w-0 flex-1 truncate">
				New session in tile {slot + 1}
			</span>
			{keys[0] !== "Unassigned" && <KeyCaps keys={keys} className="ml-auto" />}
		</CommandItem>
	);
}
