import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Textarea } from "@superset/ui/textarea";
import { useRef, useState } from "react";

export function UserMessageEditor({
	initialText,
	onCancel,
	onSubmit,
}: {
	initialText: string;
	onCancel: () => void;
	onSubmit: (text: string) => void;
}) {
	const [text, setText] = useState(initialText);
	const rootRef = useRef<HTMLDivElement>(null);
	/** The editor goes away with the focus in it, so the row the arrow keys are on takes it first. */
	const returnFocus = () =>
		rootRef.current
			?.closest<HTMLElement>("[data-walked]")
			?.focus({ preventScroll: true });
	const cancel = () => {
		returnFocus();
		onCancel();
	};
	const submit = () => {
		if (!text.trim()) return;
		returnFocus();
		onSubmit(text);
	};
	return (
		<div
			className="ml-auto flex w-full max-w-[min(100%,36rem)] flex-col gap-2"
			ref={rootRef}
		>
			<Textarea
				autoFocus
				className="max-h-80 rounded-xl bg-foreground/10 font-sans text-sm"
				onChange={(event) => setText(event.target.value)}
				onFocus={(event) =>
					event.currentTarget.setSelectionRange(
						event.currentTarget.value.length,
						event.currentTarget.value.length,
					)
				}
				onKeyDown={(event) => {
					if (event.key === "Escape") {
						event.preventDefault();
						cancel();
					} else if (
						event.key === "Enter" &&
						!event.shiftKey &&
						!event.nativeEvent.isComposing
					) {
						event.preventDefault();
						submit();
					}
				}}
				value={text}
			/>
			<div className="flex items-center justify-end gap-2">
				<span className="mr-auto text-muted-foreground text-xs">
					<Trans>Later messages are removed.</Trans>
				</span>
				<Button onClick={cancel} size="sm" variant="ghost">
					<Trans>Cancel</Trans>
				</Button>
				<Button disabled={!text.trim()} onClick={submit} size="sm">
					<Trans>Send</Trans>
				</Button>
			</div>
		</div>
	);
}
