/** Each one, with when the user pressed it. */
const passed = new WeakMap<Event, number>();

/** Gives a Return the user pressed elsewhere in the chat to its message box. */
export function passOn(
	{ key, code, keyCode, timeStamp }: KeyboardEvent,
	box: HTMLElement,
): void {
	const event = new KeyboardEvent("keydown", {
		...{ key, code, keyCode },
		bubbles: true,
		cancelable: true,
	});
	passed.set(event, timeStamp);
	box.dispatchEvent(event);
}

/** Whether the user pressed it elsewhere. Such a key never sends a message to anyone. */
export const isPassedOn = (event: Event) => passed.has(event);

/** When the user pressed the key, which a busy window may handle later. */
export const pressedAt = (event: Event) => passed.get(event) ?? event.timeStamp;
