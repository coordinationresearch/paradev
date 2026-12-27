import { type KeyboardEvent, useEffect, useEffectEvent } from "react";
import { CardKey } from "../../../CardKey";

/** The card's reply box: Tab moves to it from the card, Enter sends, Shift-Enter starts a line. */
export function CardReplyBox({
	value,
	placeholder,
	onChange,
	onSubmit,
	onHold,
}: {
	value: string;
	placeholder: string;
	onChange: (text: string) => void;
	onSubmit: () => void;
	/** Keeps the card open while the user types. */
	onHold: (isHeld: boolean) => void;
}) {
	// A focused box that goes away, as when its answer is sent, never blurs.
	const release = useEffectEvent(() => onHold(false));
	useEffect(() => () => release(), []);

	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== "Enter" || event.shiftKey) return;
		if (event.nativeEvent.isComposing) return;
		event.preventDefault();
		onSubmit();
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
				onFocus={() => onHold(true)}
				onBlur={() => onHold(false)}
				aria-label="Reply"
				placeholder={placeholder}
				className="ph-no-capture peer field-sizing-content max-h-28 min-h-7 min-w-0 flex-1 resize-none rounded-md border border-border bg-transparent px-2 py-[5px] text-xs leading-4 outline-none placeholder:text-muted-foreground focus:border-ring"
			/>
			{!value && (
				<CardKey
					keys="Tab"
					className="absolute top-1.5 right-1.5 text-muted-foreground peer-focus:hidden"
				/>
			)}
		</div>
	);
}
