import { type MouseEvent, type RefObject, useEffect, useState } from "react";

const isMovingFold = ({ effect, playState }: Animation) =>
	playState === "running" &&
	effect instanceof KeyframeEffect &&
	Boolean(effect.target?.matches(".chat-fold"));

const nextFrame = () => new Promise(requestAnimationFrame);

const QUIET_FRAMES = 2;

/**
 * Settled is two frames in a row with no fold moving. Radix restarts a fold's animation just after it starts, which
 * ends the first one, and the scroller handles a row's last growth a frame after the row is drawn.
 */
async function foldsSettle(chat: HTMLElement) {
	let quiet = 0;
	while (true) {
		const folds = chat.getAnimations({ subtree: true }).filter(isMovingFold);
		if (folds.length > 0) {
			quiet = 0;
			await Promise.allSettled(folds.map((fold) => fold.finished));
		} else if (quiet === QUIET_FRAMES) {
			return;
		} else {
			quiet += 1;
			await nextFrame();
		}
	}
}

/**
 * A step or group the user opens or closes at the end of the chat stays under the pointer. The scroller follows the end
 * through any growth until it hears a scroll, and follows again once little is below, as in a fold's first frames open
 * and its last ones closing.
 */
export function useStayAtOpenedRow(chatRef: RefObject<HTMLElement | null>) {
	const [presses, setPresses] = useState(0);
	useEffect(() => {
		const chat = chatRef.current;
		if (presses === 0 || !chat) return;
		let isLatest = true;
		void foldsSettle(chat).then(() => {
			if (isLatest) setPresses(0);
		});
		return () => {
			isLatest = false;
		};
	}, [presses, chatRef]);
	const onClickCapture = ({ target }: MouseEvent) => {
		if (!(target instanceof Element)) return;
		const row = target.closest("button[aria-expanded]");
		if (!row) return;
		row.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
		setPresses((count) => count + 1);
	};
	return { followsEnd: presses === 0, onClickCapture };
}
