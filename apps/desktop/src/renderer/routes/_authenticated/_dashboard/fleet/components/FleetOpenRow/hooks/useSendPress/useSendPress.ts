import { type KeyboardEvent, type MouseEvent, useRef } from "react";
import { keepsFocus, swallow } from "../../../../utils/swallowHeld";

const always = () => true;

/**
 * A "Yes, send" button's handlers. A click sends only with the press that began
 * it: Space, Return or the main mouse button, on this button. `onSend` gets the
 * time of that press, and `countsAsYes` judges it. A card draws another button
 * for other words, so a press never ends on words it didn't begin on.
 */
export function useSendPress(
	key: string,
	onSend: (key: string, at: number) => void,
	isAimed: (event: MouseEvent) => boolean = always,
) {
	const pressed = useRef<{ key: string; at: number } | null>(null);
	return {
		onKeyDown: (event: KeyboardEvent) => {
			// A held Return clicks the button again each time it repeats.
			if (event.repeat) return swallow(event.nativeEvent);
			if (event.key === "Enter" || event.key === " ") {
				pressed.current = { key, at: event.nativeEvent.timeStamp };
			}
			keepsFocus.onKeyDown(event);
		},
		onMouseDown: (event: MouseEvent) => {
			pressed.current =
				event.button === 0 && isAimed(event)
					? { key, at: event.nativeEvent.timeStamp }
					: null;
			keepsFocus.onMouseDown(event);
		},
		onBlur: () => {
			pressed.current = null;
		},
		onClick: (event: MouseEvent) => {
			const press = pressed.current;
			pressed.current = null;
			if (press?.key === key && isAimed(event)) onSend(key, press.at);
		},
	};
}
