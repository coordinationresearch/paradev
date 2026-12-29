import { cn } from "@superset/ui/utils";
import type { Terminal } from "@xterm/xterm";
import {
	type ComponentProps,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import type { PromptLine } from "../../hooks/usePromptLine";
import type { AnswerKey } from "../AnswerKey";
import { AnswerText, answerState } from "../AnswerText";

/**
 * The recommendation, or the answer the user stepped to, drawn in the agent's empty
 * input box as text the user has selected: Return sends it and typing takes its place. The terminal never gets
 * it, so nothing else can press Return on it.
 */
export function PromptAnswer({
	line: { rowHeight, markWidth, hasLine, background, ...place },
	text,
	highlight,
	terminal: {
		options: { fontFamily, fontSize, theme },
	},
	isFocused,
	isSending,
	isShown,
	room,
	onFit,
	...answerKey
}: Omit<ComponentProps<typeof AnswerKey>, "isShown"> & {
	line: PromptLine;
	text: string;
	/** The color of selected text. */
	highlight: string;
	terminal: Terminal;
	isFocused: boolean;
	/** The user pressed Return. It stays until the agent starts, so it never looks lost. */
	isSending: boolean;
	/** False once it said that it doesn't fit. It stays, to say when it does. */
	isShown: boolean;
	/** What it leaves free at the terminal's bottom. */
	room: number;
	/** Whether all of it can be read, since Return sends all of it. */
	onFit: (fits: boolean) => void;
}) {
	const ref = useRef<HTMLDivElement>(null);
	const [isWrapped, setIsWrapped] = useState(false);
	const measure = useEffectEvent(() => {
		const box = ref.current;
		const over = box?.parentElement;
		if (!box || !over) return;
		const wraps = box.offsetHeight > rowHeight * 1.5;
		setIsWrapped(wraps);
		const lineBelow = wraps ? rowHeight : 0;
		const end = box.offsetTop + box.offsetHeight + lineBelow + room;
		onFit(end <= over.clientHeight + 1 && box.scrollWidth <= box.clientWidth);
	});
	// After each render: its words, the font or the line under it may have changed.
	useLayoutEffect(() => measure());
	useEffect(() => {
		const over = ref.current?.parentElement;
		if (!over) return;
		const observer = new ResizeObserver(() => measure());
		observer.observe(over);
		return () => observer.disconnect();
	}, []);
	const backgroundColor = background ?? theme?.background;
	return (
		<div
			ref={ref}
			data-fleet-prompt-answer={answerState({ isShown, isSending, isFocused })}
			className={cn(
				// Over the terminal's own layer for links, which would take the clicks on its keys.
				"pointer-events-none absolute z-[3] whitespace-pre-wrap break-words",
				!isShown && "invisible",
			)}
			style={{
				...place,
				lineHeight: `${rowHeight}px`,
				fontFamily,
				fontSize,
				color: theme?.foreground,
				// Hides the agent's cursor, and the rows a long answer runs over.
				backgroundColor,
			}}
		>
			{/* A long answer runs over the box's bottom line, so the box gets a new one under it. */}
			{isWrapped && (
				<>
					<div
						className="absolute right-full bottom-0"
						style={{
							top: rowHeight,
							width: markWidth,
							backgroundColor,
						}}
					/>
					<div
						data-fleet-prompt-line=""
						className="absolute top-full right-0 flex items-center"
						style={{
							left: -markWidth,
							height: rowHeight,
							backgroundColor,
						}}
					>
						{hasLine && <div className="h-px w-full bg-current opacity-50" />}
					</div>
				</>
			)}
			<AnswerText {...answerKey} {...{ text, highlight, isSending, isShown }} />
		</div>
	);
}
