import { cn } from "@superset/ui/utils";
import { type HotkeyId, useBinding, useHotkeyDisplay } from "renderer/hotkeys";
import { useCommandHeldStore } from "../../utils/commandHeld";
import { useProjectNumbersStore } from "../../utils/projectNumbers";

/**
 * The shortcut, such as ⌘3, that opens a project. It goes first in the project's
 * row, and holding ⌘ slides the icon and name right to show it.
 */
export function FleetProjectNumber({ projectId }: { projectId: string }) {
	const isHeld = useCommandHeldStore((state) => state.isHeld);
	const at = useProjectNumbersStore((state) => state.ids.indexOf(projectId));
	// Any registered id will do for a project with no number, which draws nothing.
	const hotkey = `JUMP_TO_WORKSPACE_${Math.max(at, 0) + 1}` as HotkeyId;
	const isAssigned = useBinding(hotkey) !== null;
	const { text } = useHotkeyDisplay(hotkey);
	if (at === -1 || !isAssigned) return null;
	return (
		<span
			aria-hidden
			data-fleet-number={isHeld ? at + 1 : undefined}
			className={cn(
				"peer grid shrink-0 transition-[grid-template-columns,opacity] duration-150 ease-out motion-reduce:transition-none",
				isHeld ? "grid-cols-[1fr] opacity-100" : "grid-cols-[0fr] opacity-0",
			)}
		>
			<span className="min-w-0 translate-y-px overflow-hidden whitespace-nowrap font-mono text-[11px] text-foreground tabular-nums">
				<span className="inline-block min-w-[22px] pr-2">{text}</span>
			</span>
		</span>
	);
}
