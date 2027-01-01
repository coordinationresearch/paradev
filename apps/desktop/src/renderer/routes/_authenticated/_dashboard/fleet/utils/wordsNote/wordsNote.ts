import { canSendWords, isGoing, type WordsView } from "../fleetWords";

const CHANGED = "The words changed";
const UNSURE = "May have gone. Check the app.";

/** The launcher's note in any state, with what the state itself has to say. */
export function wordsNote(
	{ state, note }: Pick<WordsView, "state" | "note">,
	isShort = false,
): string {
	switch (state) {
		case "loading":
			return note || "Getting the message from the app";
		case "changed": {
			const changed = isShort ? "Changed" : CHANGED;
			return note && note !== CHANGED ? `${changed}. ${note}` : changed;
		}
		case "refused":
			return note || "It wasn't sent";
		case "unsure":
			return note && note !== UNSURE ? `${UNSURE} ${note}` : UNSURE;
		case "error":
			return note || "The app didn't give the message";
		default:
			return note;
	}
}

/** Whether the note says nothing that went wrong. */
export const isPlainNote = (words: WordsView) =>
	words.state === "loading" ||
	isGoing(words) ||
	(words.state === "ready" && canSendWords(words));
