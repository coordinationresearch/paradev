import { resolveHotkeyFromEvent } from "renderer/hotkeys";
import { TAKE } from "../../../../utils/fleetAsks";

/** Whether the user gave an answer's key to something else in the app. */
export function isKeyTaken(n: number, isEdit = false): boolean {
	const press = new KeyboardEvent("keydown", {
		key: n === TAKE ? "Enter" : `${n}`,
		code: n === TAKE ? "Enter" : `Digit${n}`,
		altKey: true,
		shiftKey: isEdit,
	});
	return resolveHotkeyFromEvent(press) !== null;
}
