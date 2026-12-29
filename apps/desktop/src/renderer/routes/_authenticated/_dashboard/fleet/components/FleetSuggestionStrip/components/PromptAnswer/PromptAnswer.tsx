import { Kbd } from "@superset/ui/kbd";
import { cn } from "@superset/ui/utils";
import type { Terminal } from "@xterm/xterm";
import {
	type MouseEvent,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { keepsFocus } from "../../../../utils/swallowHeld";
import type { PromptLine } from "../../hooks/usePromptLine";

/**
 * The recommendation, drawn in the agent's empty input box as text the user has
 * selected: Return sends it and typing takes its place. The terminal never gets
 * it, so nothing else can press Return on it.
 */
export function PromptAnswer({
	line: { rowHeight, markWidth, ...place },
	text,
	terminal: {
		options: { fontFamily, fontSize, theme },
	},
	isFocused,
	isShown,
	room,
	onFit,
	onPress,
}: {
	line: PromptLine;
	text: string;
	terminal: Terminal;
	/** The terminal has the keys. Otherwise the highlight is fainter, as selected text is elsewhere. */
	isFocused: boolean;
	/** False once it said that it doesn't fit. It stays, to say when it does. */
	isShown: boolean;
	/** What it leaves free at the terminal's bottom. */
	room: number;
	/** Whether all of it can be read, since Return sends all of it. */
	onFit: (fits: boolean) => void;
	onPress: (event: MouseEvent) => void;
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
	const highlight =
		(isFocused && theme?.selectionBackground) ||
		"color-mix(in srgb, currentColor 8%, transparent)";
	return (
		<div
			ref={ref}
			data-fleet-prompt-answer={
				isShown ? (isFocused ? "focused" : "") : undefined
			}
			className={cn(
				"pointer-events-none absolute whitespace-pre-wrap break-words",
				!isShown && "invisible",
			)}
			style={{
				...place,
				lineHeight: `${rowHeight}px`,
				fontFamily,
				fontSize,
				color: theme?.foreground,
				// Hides the agent's cursor, and the rows a long answer runs over.
				backgroundColor: theme?.background,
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
							backgroundColor: theme?.background,
						}}
					/>
					<div
						data-fleet-prompt-line=""
						className="absolute top-full right-0 flex items-center"
						style={{
							left: -markWidth,
							height: rowHeight,
							backgroundColor: theme?.background,
						}}
					>
						<div className="h-px w-full bg-current opacity-50" />
					</div>
				</>
			)}
			<span style={{ backgroundColor: highlight }}>{text}</span>
			<button
				type="button"
				tabIndex={-1}
				aria-label="Send the recommendation"
				aria-keyshortcuts="Enter"
				className={cn(
					"ml-2 inline-flex h-[1lh] items-center align-top",
					isShown && "pointer-events-auto",
				)}
				{...keepsFocus}
				onClick={onPress}
			>
				<Kbd className="h-4 border border-muted-foreground/40 bg-transparent">
					{"↩\uFE0E"}
				</Kbd>
			</button>
		</div>
	);
}
