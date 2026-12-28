import { cn } from "@superset/ui/utils";
import {
	type DragEvent,
	type KeyboardEvent,
	type RefObject,
	useLayoutEffect,
} from "react";
import { LuArrowUp } from "react-icons/lu";
import { keepsFocus, swallowHeld } from "../../../../utils/swallowHeld";

/** What an input method's own keys have as their `keyCode`. */
const INPUT_METHOD = 229;

// The pane types what is dropped on it into the terminal.
const keepDrag = (event: DragEvent) => {
	event.stopPropagation();
	// The launcher sends words alone.
	if (!event.dataTransfer?.types.includes("Files")) return;
	event.preventDefault();
	event.dataTransfer.dropEffect = "none";
};
const ownDrags = {
	onDragEnter: keepDrag,
	onDragOver: keepDrag,
	onDragLeave: keepDrag,
	onDrop: keepDrag,
};

export function focusAtEnd(field: HTMLTextAreaElement): void {
	field.focus();
	field.setSelectionRange(field.value.length, field.value.length);
}

/** A plain field for a suggested answer. Nothing typed here reaches the terminal. */
export function SuggestionEditor({
	fieldRef,
	surfaceRef,
	text,
	canSend,
	onChange,
	onSend,
	onClose,
}: {
	fieldRef: RefObject<HTMLTextAreaElement | null>;
	/** The box of the terminal it answers. */
	surfaceRef: RefObject<HTMLElement | null>;
	text: string;
	/** Not while a message the user wrote waits for that terminal. */
	canSend: boolean;
	onChange: (text: string) => void;
	onSend: (text: string) => void;
	onClose: () => void;
}) {
	const words = canSend ? text.trim() : "";
	const send = () => {
		if (words) onSend(words);
	};
	// A saved edit can come back after its pane gave the terminal the focus.
	useLayoutEffect(() => {
		const isTerminals = surfaceRef.current?.contains(document.activeElement);
		if (isTerminals && fieldRef.current) focusAtEnd(fieldRef.current);
	}, [surfaceRef, fieldRef]);
	const onKeyDown = (event: KeyboardEvent) => {
		const { key, nativeEvent } = event;
		if (nativeEvent.isComposing || nativeEvent.keyCode === INPUT_METHOD) return;
		const isPlain = !(
			event.shiftKey ||
			event.altKey ||
			event.ctrlKey ||
			event.metaKey
		);
		const isSend = key === "Enter" && isPlain;
		if (!isSend && key !== "Escape") return;
		event.preventDefault();
		event.stopPropagation();
		if (event.repeat || (isSend && !words)) return;
		// The terminal gets the focus while the user may still hold the key.
		swallowHeld(nativeEvent);
		if (isSend) send();
		else onClose();
	};
	return (
		<div className="p-2" {...ownDrags}>
			<textarea
				ref={fieldRef}
				data-fleet-suggestion-field
				aria-label="Your answer"
				placeholder="Your answer"
				rows={1}
				className="field-sizing-content block max-h-40 w-full resize-none bg-transparent text-foreground text-sm outline-none placeholder:text-muted-foreground"
				value={text}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={onKeyDown}
			/>
			<div className="mt-1 flex items-center justify-between text-muted-foreground text-xs">
				<span>
					{canSend
						? "↩\uFE0E sends, esc goes back"
						: "Can't send: your waiting message goes first"}
				</span>
				<button
					type="button"
					aria-label="Send"
					aria-disabled={!words}
					className={cn(
						"flex size-6 items-center justify-center rounded-full bg-foreground/10",
						words ? "hover:bg-foreground/20" : "cursor-default opacity-50",
					)}
					{...keepsFocus}
					onClick={send}
				>
					<LuArrowUp className="size-3.5" />
				</button>
			</div>
		</div>
	);
}
