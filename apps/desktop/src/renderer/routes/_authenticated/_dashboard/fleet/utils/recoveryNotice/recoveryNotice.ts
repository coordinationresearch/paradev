import type {
	FleetRecovered,
	FleetRecoveryAnswer,
	FleetRecoverySession,
} from "shared/types/fleet-recovery";
import { SILENT_AFTER_MS } from "../goneMacs";

/** While it starts, how often to ask how far it is. */
const STARTING_REREAD_MS = 30_000;
/** The app sees a Mac go before Fleet's own list does. */
const UNSEEN_REREAD_MS = 60_000;
/** A copy that ends this close to the session's last line counts as whole. */
const WHOLE_MIN = 5;

/** What a gone Mac's pill says about continuing its open session elsewhere. */
export type RecoveryNotice =
	| {
			kind: "offer";
			/** What the user should know before the user presses; null when nothing is missing. */
			note: string | null;
			detail: string;
			isPartly: boolean;
	  }
	| { kind: "cannot"; note: string; detail: string }
	| { kind: "starting"; mac: string | null }
	| { kind: "live"; mac: string | null; workspaceId: string | null };

const firstSentence = (text: string) =>
	text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;

const sentences = (...said: (string | false | null)[]) =>
	said.filter(Boolean).join(" ");

const cannot = (why: string): RecoveryNotice => ({
	kind: "cannot",
	note: firstSentence(why),
	detail: why,
});

function amount(minutes: number): string {
	if (minutes < 90) return `${minutes} minutes`;
	const hours = Math.round(minutes / 60);
	return hours < 48 ? `${hours} hours` : `${Math.round(hours / 24)} days`;
}

function missing({ can, missingMinutes, why }: FleetRecoverySession) {
	if (can === "yes") {
		// Fleet gives a whole conversation a reason only when its files are in doubt.
		return why && "Its uncommitted files may be missing.";
	}
	if (missingMinutes === null || missingMinutes <= WHOLE_MIN) {
		return "Its last lines may be missing.";
	}
	return `The last ${amount(missingMinutes)} ${can === "partly" ? "are" : "may be"} missing.`;
}

/** Null when there is nothing to say yet, or recovery is off on this Mac. */
export function recoveryNotice(
	answer: FleetRecoveryAnswer | null | undefined,
	workspaceId: string,
): RecoveryNotice | null {
	if (!answer) return null;
	const { reading, why } = answer;
	if (!reading) return why === null ? null : cannot(why);
	const session = reading.sessions[workspaceId];
	const recovered = session?.recovered;
	if (recovered?.state === "starting") {
		return { kind: "starting", mac: recovered.mac };
	}
	if (recovered?.state === "live") {
		const { mac, workspaceId: made } = recovered;
		return { kind: "live", mac, workspaceId: made };
	}
	const { goneSince, readAt, whyNot } = reading;
	if (goneSince === null || readAt - goneSince < SILENT_AFTER_MS) return null;
	if (!session) return cannot("Fleet's list doesn't have this session.");
	if (session.isCodex) {
		return cannot("Codex sessions can't continue on another Mac yet.");
	}
	if (session.can === "no") return cannot("There's no copy to continue from.");
	if (!session.hasCopy) {
		return cannot(session.why ?? "Couldn't check for a copy.");
	}
	if (whyNot) return cannot(whyNot);
	const isPartly = session.can !== "yes";
	const isRetry = recovered?.state === "failed";
	return {
		kind: "offer",
		note:
			sentences(
				recovered?.why ? firstSentence(recovered.why) : null,
				// Its first press already took the copy as it is.
				!isRetry && missing(session),
			) || null,
		detail: sentences(
			recovered?.why ?? null,
			"Another Mac continues it from the last copy, in about 6 minutes.",
			!isRetry && session.why,
			!isRetry &&
				isPartly &&
				!session.hasFiles &&
				"No copy has uncommitted files from it.",
		),
		isPartly,
	};
}

/** When to read again without being asked, or false. */
export function rereadAfterMs(
	answer: FleetRecoveryAnswer | null | undefined,
	workspaceId: string,
): number | false {
	const reading = answer?.reading;
	if (!reading) return false;
	if (reading.sessions[workspaceId]?.recovered?.state === "starting") {
		return STARTING_REREAD_MS;
	}
	if (reading.goneSince === null) return UNSEEN_REREAD_MS;
	const wait = reading.goneSince + SILENT_AFTER_MS - reading.readAt;
	return wait > 0 && Math.max(wait, STARTING_REREAD_MS);
}

/** The answer with this session's press in it, until the next reading. */
export function withRecovered<T extends FleetRecoveryAnswer | null | undefined>(
	answer: T,
	workspaceId: string,
	recovered: FleetRecovered,
): T {
	const session = answer?.reading?.sessions[workspaceId];
	if (!answer?.reading || !session) return answer;
	return {
		...answer,
		reading: {
			...answer.reading,
			sessions: {
				...answer.reading.sessions,
				[workspaceId]: { ...session, recovered },
			},
		},
	};
}
