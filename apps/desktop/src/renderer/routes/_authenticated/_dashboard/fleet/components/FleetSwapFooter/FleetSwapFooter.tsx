import { KeyHint } from "renderer/commandPalette/ui/KeyHint";
import { useHotkeyDisplay } from "renderer/hotkeys";

/** The palette's keys while it fills a tile of the grid. */
export function FleetSwapFooter({ slot }: { slot: number }) {
	const newWorkspace = useHotkeyDisplay("NEW_WORKSPACE");
	return (
		<div className="flex h-8 shrink-0 items-center gap-4 border-t px-3.5 text-[11px] text-muted-foreground">
			<KeyHint keys={["↵"]} label={`Put in tile ${slot + 1}`} />
			<KeyHint keys={["⌘", "↵"]} label="Open full size" />
			{newWorkspace.keys[0] !== "Unassigned" && (
				<KeyHint keys={newWorkspace.keys} label="New session here" />
			)}
			<span className="ml-auto">
				<KeyHint keys={["esc"]} label="Close" />
			</span>
		</div>
	);
}
