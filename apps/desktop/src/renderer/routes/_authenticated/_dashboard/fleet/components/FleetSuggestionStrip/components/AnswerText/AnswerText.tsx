import type { ComponentProps } from "react";
import { AnswerKey } from "../AnswerKey";

/** What an answer drawn in a message box says: the words to send, or the ones on their way. */
export function AnswerText({
	text,
	highlight,
	isSending,
	...answerKey
}: ComponentProps<typeof AnswerKey> & {
	text: string;
	/** The color of selected text. */
	highlight: string;
	isSending: boolean;
}) {
	if (isSending) {
		return (
			<span className="opacity-60">
				{text}
				<output className="ml-2 font-sans text-xs">Sending</output>
			</span>
		);
	}
	return (
		<>
			<span style={{ backgroundColor: highlight }}>{text}</span>
			<AnswerKey {...answerKey} />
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
