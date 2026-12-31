import type { FleetWords, FleetWordsState } from "main/lib/fleet-actions";
import type { FleetSendWordsResult } from "main/lib/fleet-launch";

/** `unreached` is a launcher that never took the press. */
export type SendWordsResult = FleetSendWordsResult | "unreached";

/** Each press on "Yes, send" here, by the key of the words it was for. */
export type FleetSends = ReadonlyMap<
	string,
	{
		result: SendWordsResult | "pending";
		/** When the file the user pressed on was written. */
		at: number;
	}
>;

/** The words as this window draws them. */
export interface WordsView extends FleetWords {
	/** Names the item and its exact words. Other words have another key. */
	key: string;
}

/** The words the user closed here, until the launcher shows some again. */
export interface ClosedWords {
	item: string;
	/** In seconds, as the launcher writes it. */
	at: number;
	wasLoading: boolean;
}

export const wordsItem = (item: {
	hostId: string;
	workspaceId: string;
	id: string;
}) => `${item.hostId}|${item.workspaceId}|${item.id}|`;

/** These words went, or may be on their way. */
export const isGoing = ({ state }: { state: FleetWordsState }) =>
	state === "sending" || state === "sent";

/** They went or say how the user's yes went. The launcher ends that, also when their item is gone. */
export const hasOutcome = ({ state }: { state: FleetWordsState }) =>
	state !== "loading" && state !== "ready" && state !== "error";

/** A refusal in the file with `canSend` sent nothing, so the user may press again. */
const waitsForYes = ({ state }: FleetWords) =>
	state === "ready" || state === "changed" || state === "refused";

/** Only with all the user has to read: who gets it, where, and what. */
export const canSendWords = (words: FleetWords) =>
	waitsForYes(words) &&
	words.canSend &&
	words.sha256 !== "" &&
	words.person.trim() !== "" &&
	words.network.trim() !== "" &&
	(words.files.length > 0 || words.words.some((text) => text.trim() !== ""));

/** The launcher's file, with what a press here did before the file says so. */
export function wordsView(file: FleetWords, sends: FleetSends): WordsView {
	const key = wordsItem(file) + file.sha256;
	const view = { ...file, key };
	const send = file.sha256 ? sends.get(key) : undefined;
	if (!send || !waitsForYes(file)) return view;
	if (send.result === "pending") return { ...view, state: "sending" };
	// The launcher wrote again after that press, so it knows more.
	const isNewer = file.at > send.at;
	if (isNewer && !file.canSend) return view;
	switch (send.result) {
		case "sent":
			return { ...view, state: "sent" };
		case "unsure":
			return { ...view, state: "unsure" };
	}
	if (isNewer) return view;
	switch (send.result) {
		case "sending":
		case "already":
			return { ...view, state: "sending" };
		case "changed":
			return {
				...view,
				state: "refused",
				canSend: false,
				note: "The words changed",
			};
		case "refused":
			return { ...view, state: "refused", canSend: false };
		case "unreached":
			return { ...view, note: "The launcher didn't answer" };
	}
}

/** The presses that still say something. One that may have sent its words does until the launcher says that it didn't. */
export function keptSends(
	sends: FleetSends,
	file: FleetWords | null,
): FleetSends {
	const wasNotSent = file?.state === "refused" || file?.state === "error";
	const isNew = file === null || file.state === "loading";
	return new Map(
		[...sends].filter(([key, { result }]) => {
			if (result === "pending") return true;
			if (file && wasNotSent && key.startsWith(wordsItem(file))) return false;
			return !(
				isNew &&
				(result === "refused" || result === "changed" || result === "unreached")
			);
		}),
	);
}

export const isClosed = (closed: ClosedWords | null, file: FleetWords) =>
	closed !== null &&
	closed.item === wordsItem(file) &&
	file.at <= closed.at &&
	(closed.wasLoading || file.state !== "loading");
