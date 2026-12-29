import { cn } from "@superset/ui/utils";
import {
	type ComponentProps,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useRef,
} from "react";
import type { AnswerKey } from "../AnswerKey";
import { AnswerText, answerState } from "../AnswerText";

/**
 * The recommendation, or the answer the user stepped to, in the chat view's empty
 * message box, drawn as text the user has selected, as `PromptAnswer` is in the agent's own. The box grows to fit it.
 * It isn't in the message, so a file the user adds or a word the user types never goes out with it.
 */
export function ChatAnswer({
	text,
	highlight,
	isFocused,
	isSending,
	isShown,
	onFit,
	...answerKey
}: Omit<ComponentProps<typeof AnswerKey>, "isShown"> & {
	text: string;
	/** The color of selected text. */
	highlight: string;
	isFocused: boolean;
	/** The user pressed Return. It stays until the agent starts, so it never looks lost. */
	isSending: boolean;
	/** False once it said that it doesn't fit. It stays, to say when it does. */
	isShown: boolean;
	/** Whether all of it can be read, since Return sends all of it. */
	onFit: (fits: boolean) => void;
}) {
	const ref = useRef<HTMLDivElement>(null);
	/** The size of a pane that was too short for the message box with all of this in it. */
	const shortPane = useRef<string>(undefined);
	const measure = useEffectEvent(() => {
		const box = ref.current;
		const pane = box?.closest('[data-theme-surface="chat"]');
		if (!box || !pane) return;
		const size = `${pane.clientWidth} ${pane.clientHeight}`;
		// Only the shown one says so, since the box is short without it.
		const room = box.closest("[data-chat-box-room]");
		const isCut = room !== null && room.scrollHeight > room.clientHeight + 1;
		if (isShown && isCut) shortPane.current = size;
		onFit(
			box.scrollHeight <= box.clientHeight + 1 && shortPane.current !== size,
		);
	});
	useLayoutEffect(() => measure());
	useEffect(() => {
		if (!ref.current) return;
		const observer = new ResizeObserver(() => measure());
		observer.observe(ref.current);
		const pane = ref.current.closest('[data-theme-surface="chat"]');
		if (pane) observer.observe(pane);
		return () => observer.disconnect();
	}, []);
	return (
		<div
			ref={ref}
			data-fleet-prompt-answer={answerState({ isShown, isSending, isFocused })}
			// The same room and type as the message the user would write there.
			className={cn(
				// Over the message box, which would take the clicks on its keys.
				"pointer-events-none z-[1] max-h-48 min-w-0 self-start overflow-hidden whitespace-pre-wrap break-words px-2 py-2.5 text-sm [grid-area:1/1]",
				!isShown && "invisible absolute inset-x-0 top-0",
			)}
		>
			<AnswerText {...answerKey} {...{ text, highlight, isSending, isShown }} />
		</div>
	);
}
