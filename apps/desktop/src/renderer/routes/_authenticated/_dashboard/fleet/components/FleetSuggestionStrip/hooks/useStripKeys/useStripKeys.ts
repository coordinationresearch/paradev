import { type RefObject, useEffect, useEffectEvent } from "react";
import { resolveHotkeyFromEvent } from "renderer/hotkeys";
import { TAKE } from "../../../../utils/fleetAsks";
import { isPassedOn, pressedAt } from "../../../../utils/passedReturn";
import { swallow, swallowHeld } from "../../../../utils/swallowHeld";

/** What a keydown's `keyCode` is while an input method has the key. */
const INPUT_METHOD = 229;
/** The keys by where they are, since each keyboard layout types something else on them. */
const PLACES = ["Digit1", "Digit2", "Digit3"];
const ARROWS = {
	ArrowDown: "down",
	ArrowUp: "up",
	ArrowRight: "right",
} as const;

export interface StripKey {
	/** `TAKE`, or a suggested answer's place. */
	n: number;
	/** When the user pressed it. */
	at: number;
	/** ⌥⇧ opens a suggested answer for editing; ⌥ alone sends it. */
	isEdit: boolean;
	/** Return alone, which is the strip's only while the recommendation is in the agent's box. */
	isPlain?: boolean;
	/** The user pressed it outside the box, and the chat gave it to the box. */
	isPassedOn?: boolean;
	/** An arrow alone, which is the strip's only then too. */
	arrow?: (typeof ARROWS)[keyof typeof ARROWS];
}

function stripKey(event: KeyboardEvent): StripKey | null {
	if (
		event.ctrlKey ||
		event.metaKey ||
		event.isComposing ||
		event.keyCode === INPUT_METHOD
	) {
		return null;
	}
	const at = pressedAt(event);
	if (!event.altKey) {
		if (event.shiftKey) return null;
		const key = {
			...{ n: TAKE, at, isEdit: false, isPlain: true },
			isPassedOn: isPassedOn(event),
		};
		if (event.key === "Enter") return key;
		const arrow = ARROWS[event.key as keyof typeof ARROWS];
		return arrow ? { ...key, arrow } : null;
	}
	if (event.key === "Enter") {
		return event.shiftKey ? null : { n: TAKE, at, isEdit: false };
	}
	const place = PLACES.indexOf(event.code);
	return place < 0 ? null : { n: place + 1, at, isEdit: event.shiftKey };
}

/**
 * The strip's keys typed in the terminal under `surfaceRef`, before the
 * terminal sees them: ↩, ↓, ↑, →, ⌥↩, and ⌥ or ⌥⇧ with 1 to 3. `onKey` says whether
 * it used the key. Then no terminal gets any of that press, its repeats or its
 * release; otherwise the terminal gets the key unchanged.
 */
export function useStripKeys(
	surfaceRef: RefObject<HTMLElement | null>,
	onKey: (key: StripKey) => boolean,
): void {
	const use = useEffectEvent(onKey);
	useEffect(() => {
		const surface = surfaceRef.current;
		if (!surface) return;
		const onKeyDown = (event: KeyboardEvent) => {
			const key = event.repeat ? null : stripKey(event);
			// A key the user gave to something else in the app stays that.
			if (!key || resolveHotkeyFromEvent(event) || !use(key)) return;
			swallow(event);
			swallowHeld(event);
		};
		surface.addEventListener("keydown", onKeyDown, true);
		return () => surface.removeEventListener("keydown", onKeyDown, true);
	}, [surfaceRef]);
}
