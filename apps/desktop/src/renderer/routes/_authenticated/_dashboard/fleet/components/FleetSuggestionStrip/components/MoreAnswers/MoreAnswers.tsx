import { Kbd } from "@superset/ui/kbd";
import { cn } from "@superset/ui/utils";
import { type ReactNode, useRef } from "react";
import { createPortal, flushSync } from "react-dom";
import { LuChevronUp } from "react-icons/lu";
import { keepsFocus, swallowHeld } from "../../../../utils/swallowHeld";
import type { useMoreAnswers } from "../../hooks/useMoreAnswers";

/**
 * How many more answers there are, at the end of the strip's line. `children`
 * are the answers, drawn in `over`, and a pointer on them is still in this box.
 */
export function MoreAnswers({
	count,
	hasKeys,
	isAlone,
	isHidden,
	more: { isOpen, close, onPointerEnter, onPointerLeave, onToggle },
	over,
	className,
	children,
}: {
	count: number;
	hasKeys: boolean;
	/** No answer is beside it, so there is no line to keep in place. */
	isAlone: boolean;
	/** Something else is open over the terminal. It keeps its room, so the line stays put. */
	isHidden: boolean;
	more: ReturnType<typeof useMoreAnswers>;
	over: HTMLElement | null;
	/** The answers' box. */
	className: string;
	children: ReactNode;
}) {
	const countRef = useRef<HTMLButtonElement>(null);
	const answersRef = useRef<HTMLDivElement>(null);
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: Escape from the buttons inside
		<div
			className={cn("flex shrink-0", isHidden && "invisible")}
			onKeyDown={(event) => {
				if (event.key !== "Escape" || !isOpen) return;
				event.stopPropagation();
				swallowHeld(event.nativeEvent);
				countRef.current?.focus();
				close();
			}}
			onPointerEnter={onPointerEnter}
			onPointerLeave={onPointerLeave}
		>
			<button
				ref={countRef}
				type="button"
				data-fleet-more-answers=""
				aria-label={`${count} more ${count === 1 ? "answer" : "answers"}`}
				aria-expanded={isOpen}
				className="-outline-offset-2 flex h-full items-center gap-1.5 px-2 text-muted-foreground text-xs hover:text-foreground"
				{...keepsFocus}
				onClick={(event) => {
					let isOpening = false;
					flushSync(() => {
						isOpening = onToggle();
					});
					// Pressed from the keyboard. The answers are elsewhere on the page, so Tab wouldn't reach them.
					if (isOpening && event.detail === 0) {
						answersRef.current?.querySelector("button")?.focus();
					}
				}}
			>
				{/* Nothing more while they show. Beside an answer the words keep their room, so the line stays put. */}
				<span
					className={cn(
						"@max-[30rem]/strip:hidden",
						isOpen && (isAlone ? "hidden" : "invisible"),
					)}
				>
					{count} more
				</span>
				{hasKeys && (
					<Kbd className="border border-muted-foreground/40 bg-transparent">
						⌥
					</Kbd>
				)}
				<LuChevronUp className={cn("size-3.5", isOpen && "rotate-180")} />
			</button>
			{isOpen &&
				over &&
				createPortal(
					<div ref={answersRef} className={className}>
						{children}
					</div>,
					over,
				)}
		</div>
	);
}
