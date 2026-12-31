import { cn } from "@superset/ui/utils";
import type { KeyboardEvent } from "react";

/** The card's reply box: Enter sends, Shift-Enter or ⌥Enter starts a line. */
export function CardReplyBox({
	value,
	placeholder,
	onChange,
	onSubmit,
	className,
}: {
	value: string;
	placeholder: string;
	onChange: (text: string) => void;
	onSubmit: () => void;
	className?: string;
}) {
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
				rows={1}
				value={value}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={onKeyDown}
				aria-label="Reply"
				placeholder={placeholder}
				className={cn(
					"ph-no-capture field-sizing-content max-h-28 min-h-7 min-w-0 flex-1 resize-none rounded-md border border-border bg-transparent px-2 py-[5px] text-xs leading-4 outline-none placeholder:text-muted-foreground focus:border-ring",
					className,
				)}
			/>
		</div>
	);
}
