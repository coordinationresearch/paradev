import { cn } from "@superset/ui/utils";
import { type KeyboardEvent, useEffect, useEffectEvent } from "react";
import { CardKey } from "../../../CardKey";

/** The card's reply box: Tab moves to it from the card, Enter sends, Shift-Enter or ⌥Enter starts a line. */
export function CardReplyBox({
	value,
	placeholder,
	onChange,
	onSubmit,
	onHold,
	isTabbed = true,
	className,
}: {
	value: string;
	placeholder: string;
	onChange: (text: string) => void;
	onSubmit: () => void;
	/** Keeps the card open while the user types. */
	onHold?: (isHeld: boolean) => void;
	/** Whether Tab moves to it from the card. */
	isTabbed?: boolean;
	className?: string;
}) {
	// A focused box that goes away, as when its answer is sent, never blurs.
	const release = useEffectEvent(() => onHold?.(false));
	useEffect(() => () => release(), []);

	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== "Enter" || event.shiftKey) return;
		if (event.nativeEvent.isComposing) return;
		event.preventDefault();
		// Chromium starts no line for ⌥Enter by itself. This keeps the user's ⌘Z.
		if (event.altKey) document.execCommand("insertText", false, "\n");
		else onSubmit();
	};
	return (
		<div className="relative order-2 flex min-w-0 flex-1">
			<textarea
				data-fleet-card-reply=""
				data-card-key="reply"
				rows={1}
				value={value}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={onKeyDown}
				onFocus={() => onHold?.(true)}
				onBlur={() => onHold?.(false)}
				aria-label="Reply"
				placeholder={placeholder}
				className={cn(
					"ph-no-capture peer field-sizing-content max-h-28 min-h-7 min-w-0 flex-1 resize-none rounded-md border border-border bg-transparent px-2 py-[5px] text-xs leading-4 outline-none placeholder:text-muted-foreground focus:border-ring",
					className,
				)}
			/>
			{isTabbed && !value && (
				<CardKey
					keys="Tab"
					className="absolute top-1.5 right-1.5 text-muted-foreground peer-focus:hidden"
				/>
			)}
		</div>
	);
}
