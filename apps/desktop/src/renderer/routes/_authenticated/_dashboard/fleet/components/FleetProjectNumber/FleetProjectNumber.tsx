import { type HotkeyId, useBinding, useHotkeyDisplay } from "renderer/hotkeys";
import { useCommandHeldStore } from "../../utils/commandHeld";
import { useProjectNumbersStore } from "../../utils/projectNumbers";

/**
 * The shortcut, such as ⌘3, that opens a project or a section. It takes the
 * place of the row's icon while ⌘ is held.
 */
export function FleetProjectNumber({ id }: { id: string }) {
	const isHeld = useCommandHeldStore((state) => state.isHeld);
	const at = useProjectNumbersStore((state) => state.ids.indexOf(id));
	// Any registered id will do for a row with no number, which draws nothing.
	const hotkey = `JUMP_TO_WORKSPACE_${Math.max(at, 0) + 1}` as HotkeyId;
	const isAssigned = useBinding(hotkey) !== null;
	const { keys } = useHotkeyDisplay(hotkey);
	if (!isHeld || at === -1 || !isAssigned) return null;
	return (
		<span
			aria-hidden
			data-fleet-number={at + 1}
			className="absolute inset-0 flex -translate-x-0.5 translate-y-px items-center justify-center gap-0.5 whitespace-nowrap font-bold font-mono text-[14px] text-foreground tabular-nums"
		>
			<span className="translate-y-px font-normal text-[11px] opacity-50">
				{keys.slice(0, -1).join("")}
			</span>
			{keys.at(-1)}
		</span>
	);
}
