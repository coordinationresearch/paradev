import {
	type RefObject,
	useEffect,
	useEffectEvent,
	useRef,
	useState,
} from "react";
import { swallow, swallowHeld } from "../../../../utils/swallowHeld";

/** Long enough that ⌥← or a pointer on its way past opens nothing. */
const OPEN_MS = 180;

/** Long enough to cross from the count to the answers over it. */
const CLOSE_MS = 150;

/** ⌥ with these is an answer's own key. */
const ANSWER_KEYS = ["Digit1", "Digit2", "Digit3"];

/** What opened the answers. A press leaves them open, and the others close as the user lets go or leaves. */
type OpenedBy = "key" | "pointer" | "press";

/**
 * Whether the suggested answers are open over the terminal: while the user holds ⌥
 * there or points at them. A click on their count or an answer's key leaves
 * them open until another click, Escape or a key the user types in the terminal. They
 * close when `answers` changes, so a key never sends one the user hasn't seen.
 */
export function useMoreAnswers({
	answers,
	opensByKey,
	surfaceRef,
}: {
	/** Which question and answers these are. Null with none to open. */
	answers: string | null;
	/** Holding ⌥ opens them. Not while the user steps through them in the agent's box. */
	opensByKey: boolean;
	/** The box the user's keys go to. */
	surfaceRef: RefObject<HTMLElement | null>;
}) {
	const [opened, setOpened] = useState<{
		answers: string;
		by: OpenedBy;
	} | null>(null);
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const closedBy = useRef<Event>(undefined);
	const isOpen = answers !== null && opened?.answers === answers;

	const open = (by: OpenedBy) => {
		clearTimeout(timer.current);
		if (answers !== null) setOpened({ answers, by });
	};
	const openSoon = (by: OpenedBy) => {
		clearTimeout(timer.current);
		if (answers === null || isOpen) return;
		timer.current = setTimeout(() => setOpened({ answers, by }), OPEN_MS);
	};
	const close = () => {
		clearTimeout(timer.current);
		setOpened(null);
	};
	const closeIf = (by: OpenedBy) => {
		// What a pointer opened closes on its own time, whatever ⌥ does.
		if (isOpen && opened?.by !== by) return;
		close();
	};

	const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
		const isAlone = !event.ctrlKey && !event.metaKey && !event.shiftKey;
		if (event.key === "Alt" && isAlone) {
			if (!event.repeat && opensByKey) openSoon("key");
			return;
		}
		if (event.key === "Shift" || ANSWER_KEYS.includes(event.code)) return;
		if (event.key === "Escape" && isOpen && opened?.by === "press") {
			// This one is for the answers, not for the agent.
			swallow(event);
			swallowHeld(event);
		}
		// Any other key is for the terminal.
		if (opened?.by === "pointer") clearTimeout(timer.current);
		else {
			if (isOpen) closedBy.current = event;
			close();
		}
	});
	const onKeyUp = useEffectEvent((event: KeyboardEvent) => {
		if (event.key === "Alt") closeIf("key");
	});
	const onBlur = useEffectEvent(() => closeIf("key"));
	useEffect(() => {
		const surface = surfaceRef.current;
		// The terminal stops the keys it uses.
		surface?.addEventListener("keydown", onKeyDown, true);
		window.addEventListener("keyup", onKeyUp, true);
		window.addEventListener("blur", onBlur);
		return () => {
			clearTimeout(timer.current);
			surface?.removeEventListener("keydown", onKeyDown, true);
			window.removeEventListener("keyup", onKeyUp, true);
			window.removeEventListener("blur", onBlur);
		};
	}, [surfaceRef]);

	return {
		isOpen,
		/** Whether the key being pressed found them open. They may be drawn closed before its next listener. */
		wereOpen: () =>
			isOpen ||
			(closedBy.current !== undefined && closedBy.current === window.event),
		/** The user asked for one that isn't on show: the user reads them first. */
		openToRead: () => open("press"),
		close,
		onPointerEnter: () => {
			// Back before it closed.
			if (isOpen) clearTimeout(timer.current);
			else openSoon("pointer");
		},
		onPointerLeave: () => {
			clearTimeout(timer.current);
			timer.current = setTimeout(() => closeIf("pointer"), CLOSE_MS);
		},
		/** Whether they are open now. */
		onToggle: (): boolean => {
			if (isOpen && opened?.by === "press") {
				close();
				return false;
			}
			open("press");
			return true;
		},
	};
}
