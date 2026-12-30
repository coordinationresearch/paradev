import { cn } from "@superset/ui/utils";
import type { ComponentProps } from "react";
import { keepsFocus } from "../../../../utils/swallowHeld";
import { AnswerKey } from "../AnswerKey";

/** What an answer drawn in a message box says: the words to send or what to open, or the ones on their way. */
export function AnswerText({
	text,
	isFocused,
	isSending,
	opens,
	...answerKey
}: ComponentProps<typeof AnswerKey> & {
	text: string;
	/** The box has the keyboard. Otherwise it's gray, and a click on it only puts the keyboard there. */
	isFocused: boolean;
	isSending: boolean;
}) {
	if (isSending) {
		return (
			<span className="opacity-60">
				{text}
				<output className="ml-2 font-sans text-xs">
					{opens ? "Opening" : "Sending"}
				</output>
			</span>
		);
	}
	return (
		<>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: ↩ beside it is the button */}
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: ↩ beside it is the button */}
			<span
				data-fleet-answer-words=""
				className={cn(
					// Wider than the words on both sides without moving them.
					"-mx-1 box-decoration-clone rounded-[4px] px-1",
					isFocused ? "cursor-pointer bg-(--fleet-draft)" : "bg-current/8",
					isFocused && answerKey.isShown && "pointer-events-auto",
				)}
				onMouseDown={keepsFocus.onMouseDown}
				onClick={answerKey.onPress}
			>
				{text}
			</span>
			<AnswerKey opens={opens} {...answerKey} />
		</>
	);
}

/** The value of `data-fleet-prompt-answer`. */
export function answerState({
	isShown,
	isSending,
	isFocused,
}: {
	isShown: boolean;
	isSending: boolean;
	isFocused: boolean;
}): string | undefined {
	if (!isShown) return undefined;
	if (isSending) return "sending";
	return isFocused ? "focused" : "";
}
