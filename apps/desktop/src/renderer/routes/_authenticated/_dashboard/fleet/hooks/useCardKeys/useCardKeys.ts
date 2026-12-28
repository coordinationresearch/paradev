import {
	type RefObject,
	useEffect,
	useEffectEvent,
	useRef,
	useState,
} from "react";
import { cardKeyOf, moveTakesKeys, opensWithKeys } from "../../utils/cardKeys";

const MODIFIERS = new Set([
	"Meta",
	"Shift",
	"Control",
	"Alt",
	"CapsLock",
	"Fn",
]);

/** An embedded page keeps the keys it has, so the card can't have them. */
const windowHasKeys = () =>
	document.hasFocus() &&
	!["WEBVIEW", "IFRAME"].includes(document.activeElement?.tagName ?? "");

/**
 * Lets the hover card answer to the keyboard while a terminal has the focus.
 * Its keys are the card's only while the pointer is on the card or its row and
 * the mouse is the last thing the user touched. Typing anything else gives them back.
 * Returns whether they are the card's.
 */
export function useCardKeys({
	cardRef,
	row,
	openId,
	onClose,
}: {
	cardRef: RefObject<HTMLElement | null>;
	/** The row the card opened from. */
	row: HTMLElement | null;
	/** The open card's session. */
	openId: string | null;
	onClose: () => void;
}): boolean {
	const last = useRef({ movedAt: 0, typedAt: 0 });
	const movedOver = useRef<Element | null>(null);
	const [takenBy, setTakenBy] = useState<string | null>(null);
	const isOn = openId !== null && takenBy === openId;

	useEffect(() => {
		setTakenBy(
			openId &&
				windowHasKeys() &&
				// Scrolling can bring another row under a mouse that moved a moment ago.
				row?.contains(movedOver.current) &&
				opensWithKeys(last.current, Date.now())
				? openId
				: null,
		);
	}, [openId, row]);

	const isUnderPointer = () =>
		[cardRef.current, row].some((element) => element?.matches(":hover"));

	const onMove = useEffectEvent((over: Element | null) => {
		const now = Date.now();
		last.current.movedAt = now;
		movedOver.current = over;
		if (!openId || isOn) return;
		if (![cardRef.current, row].some((element) => element?.contains(over)))
			return;
		if (moveTakesKeys(last.current, now) && windowHasKeys()) setTakenBy(openId);
	});

	const giveBack = () => {
		last.current.typedAt = Date.now();
		setTakenBy(null);
	};

	const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
		if (MODIFIERS.has(event.key)) return;
		const card = openId ? cardRef.current : null;
		const target = event.target instanceof Element ? event.target : null;
		const isAnswering = !!card?.querySelector("[data-fleet-card-status]");
		const isInCard =
			!!card &&
			!!target &&
			(card.contains(target) ||
				// The reply box the user answered from is gone, and the keyboard is no one's yet.
				(isAnswering && target === document.body));
		const name = cardKeyOf(event);
		if (!card || !name || !(isInCard || (isOn && isUnderPointer()))) {
			if (!isInCard) giveBack();
			return;
		}
		const control = card.querySelector<HTMLElement>(
			`[data-card-key="${name}"]`,
		);
		if (!control && !isAnswering && event.key === "z") {
			// Nothing to take back, so ⌘Z is the editor's or the reply box's.
			if (!isInCard) giveBack();
			return;
		}
		// A button the user tabbed to is pressed by its own Enter, and the reply box has its own keys.
		const isBoxKey =
			isInCard &&
			((name === "open" && !!target?.closest("button, textarea")) ||
				name === "reply" ||
				(name === "yes" && !control));
		if (isBoxKey && !isAnswering) return;
		// Its keys never reach the terminal, even with no control for one or as an answer leaves.
		event.preventDefault();
		event.stopImmediatePropagation();
		if (event.repeat) return;
		if (control && name === "reply") control.focus();
		else if (control) control.click();
		else if (event.key === "Escape" && !isAnswering) onClose();
	});

	useEffect(() => {
		let x = Number.NaN;
		let y = Number.NaN;
		const onMouseMove = (event: MouseEvent) => {
			// Chromium also sends a move when the page shifts under a still pointer.
			const isFirst = Number.isNaN(x);
			if (event.screenX === x && event.screenY === y) return;
			x = event.screenX;
			y = event.screenY;
			if (isFirst) return;
			onMove(event.target instanceof Element ? event.target : null);
		};
		// Capture runs before the terminal, the grid and the popover's own Escape.
		const onKey = (event: KeyboardEvent) => onKeyDown(event);
		window.addEventListener("mousemove", onMouseMove, true);
		window.addEventListener("keydown", onKey, true);
		return () => {
			window.removeEventListener("mousemove", onMouseMove, true);
			window.removeEventListener("keydown", onKey, true);
		};
	}, []);

	return isOn;
}
