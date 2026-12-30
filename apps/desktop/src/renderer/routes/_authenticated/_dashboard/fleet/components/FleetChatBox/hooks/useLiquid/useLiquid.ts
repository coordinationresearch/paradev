import { type RefObject, useEffect } from "react";
import { reducesMotion } from "../../../../utils/rowSlide";

/** The app's numbers for its Reply box (`liquid-feel.ts`). */
const GROWS_PX = 8;
const LEANS_PX = { x: 1.5, y: 1 };
const DOWN = { duration: 120, easing: "cubic-bezier(.2, 0, 0, 1)" };
const UP = { duration: 320, easing: "cubic-bezier(.16, 1, .3, 1)" };
const LEAN = { duration: 90, easing: "ease-out" };

const towards = (at: number, start: number, size: number) =>
	size > 0
		? Math.max(-1, Math.min(1, (at - start - size / 2) / (size / 2)))
		: 0;

/**
 * the app's Liquid Glass: a light follows the pointer over the box, and a press
 * where the cursor goes makes the box grow and lean until the user lets go.
 */
export function useLiquid(ref: RefObject<HTMLElement | null>) {
	useEffect(() => {
		const box = ref.current;
		if (!box) return;
		let grow: Animation | null = null;
		let lean: Animation | null = null;
		let isHeld = false;
		let frame = 0;
		let last: PointerEvent | null = null;

		const leanTo = (translate: string, how: KeyframeAnimationOptions) => {
			const now = getComputedStyle(box).translate;
			lean?.cancel();
			lean = box.animate(
				[{ translate: now === "none" ? "0px 0px" : now }, { translate }],
				{ ...how, fill: "forwards" },
			);
			return lean;
		};
		const follow = () => {
			frame = 0;
			if (!last) return;
			const { left, top, width, height } = box.getBoundingClientRect();
			box.style.setProperty("--liquid-x", `${last.clientX - left}px`);
			box.style.setProperty("--liquid-y", `${last.clientY - top}px`);
			if (!isHeld || reducesMotion()) return;
			const x = towards(last.clientX, left, width) * LEANS_PX.x;
			const y = towards(last.clientY, top, height) * LEANS_PX.y;
			leanTo(`${x}px ${y}px`, LEAN);
		};
		const onMove = (event: PointerEvent) => {
			last = event;
			if (!frame) frame = requestAnimationFrame(follow);
		};
		const release = () => {
			if (!isHeld) return;
			isHeld = false;
			delete box.dataset.held;
			if (!grow) return;
			const { scale } = getComputedStyle(box);
			grow.cancel();
			grow = null;
			box.animate([{ scale: scale === "none" ? "1" : scale }, { scale: "1" }], {
				...UP,
			});
			const back = leanTo("0px 0px", UP);
			back.finished.then(
				() => back.cancel(),
				() => {},
			);
		};
		const onDown = (event: PointerEvent) => {
			const isButton = (event.target as Element).closest("button, a") !== null;
			if (isHeld || !event.isPrimary || event.button !== 0 || isButton) return;
			isHeld = true;
			box.dataset.held = "";
			onMove(event);
			if (reducesMotion()) return;
			const scale = String(1 + (2 * GROWS_PX) / box.offsetWidth);
			grow = box.animate([{ scale: "1" }, { scale }], {
				...DOWN,
				fill: "forwards",
			});
		};

		box.addEventListener("pointermove", onMove);
		box.addEventListener("pointerdown", onDown);
		const ends = ["pointerup", "pointercancel", "blur"] as const;
		for (const end of ends) window.addEventListener(end, release);
		const onHeldMove = (event: PointerEvent) => {
			if (isHeld) onMove(event);
		};
		window.addEventListener("pointermove", onHeldMove);
		return () => {
			cancelAnimationFrame(frame);
			box.removeEventListener("pointermove", onMove);
			box.removeEventListener("pointerdown", onDown);
			for (const end of ends) window.removeEventListener(end, release);
			window.removeEventListener("pointermove", onHeldMove);
			grow?.cancel();
			lean?.cancel();
		};
	}, [ref]);
}
