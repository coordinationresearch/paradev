import { useEffect, useEffectEvent } from "react";
import { swallow, swallowHeld } from "../../../../utils/swallowHeld";

/** What a keydown's `keyCode` is while an input method has the key. */
const INPUT_METHOD = 229;

const isPlainEscape = (event: KeyboardEvent) =>
	event.key === "Escape" &&
	!event.repeat &&
	!event.isComposing &&
	event.keyCode !== INPUT_METHOD &&
	!(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey);

/**
 * Closes what is open over the row on an Escape in it or in its terminal, where the same key
 * would stop the agent. No terminal gets any of that press.
 */
export function useListEscape(
	isOpen: boolean,
	{
		isOurs,
		onClose,
	}: { isOurs: (target: Element) => boolean; onClose: () => void },
): void {
	const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
		const { target } = event;
		if (!isPlainEscape(event)) return;
		if (!(target instanceof Element) || !isOurs(target)) return;
		swallow(event);
		swallowHeld(event);
		onClose();
	});
	useEffect(() => {
		if (!isOpen) return;
		const listener = (event: KeyboardEvent) => onKeyDown(event);
		window.addEventListener("keydown", listener, true);
		return () => window.removeEventListener("keydown", listener, true);
	}, [isOpen]);
}
