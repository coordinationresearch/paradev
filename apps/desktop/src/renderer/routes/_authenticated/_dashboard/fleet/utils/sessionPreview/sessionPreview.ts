import type { FleetAsk, FleetSaid } from "shared/types/fleet-said";
import { finishMinutes } from "../orderSidebar";
import { shortTag, splitTag } from "../rowName";
import type { SessionCard } from "../sessionCard";
import { sessionRecap } from "../sessionRecap";
import { finishIn } from "../stageTime";

/** What settles a session without opening it. */
export interface SessionPreview {
	asked: string;
	result: string;
	asks: readonly FleetAsk[];
	/** What it needs of the user, or what nobody checked. */
	needs: readonly string[];
	note: string;
	/** The note's exact time, on hover. */
	noteTime?: string;
	/** Whether its page's pictures belong on it. */
	hasPictures: boolean;
}

const SAYS_NOTHING_LEFT = /\bnothing\b/i;
/** Words that only make sense under the reply they answer: "yes", "agreed a", Fleet's own answer. */
const FEWEST_WORDS = 4;
const FROM_LAUNCHER = "(Sent from Fleet's launcher.)";
const FILE_PATH = /(?:^|\s)\S*\.(?:paradev|superset)\/attachments\/\S+/g;

function hisWords(asked: string): string {
	if (asked.includes(FROM_LAUNCHER)) return "";
	const words = asked.replace(FILE_PATH, "").trim();
	return words.split(/\s+/).length < FEWEST_WORDS ? "" : `You: ${words}`;
}

/** What a session's preview says, by the stage it's in. */
export function sessionPreview({
	name,
	card,
	said,
	isChoosing = false,
	now = Date.now(),
}: {
	name: string;
	card: SessionCard;
	said: FleetSaid | null;
	isChoosing?: boolean;
	now?: number;
}): SessionPreview {
	const { stage, text, asks, unverified } = card;
	const recap = sessionRecap(said);
	const preview: SessionPreview = {
		asked: recap.asked || hisWords(said?.asked ?? ""),
		result: recap.result || text,
		asks: [],
		needs: unverified ? [`Not tested: ${unverified}`] : [],
		note: "",
		hasPictures: false,
	};
	if (!said) return { ...preview, note: "Nothing read from its Mac yet" };
	if (isChoosing || said.kind === "failed") {
		return { ...preview, result: recap.result, needs: [text] };
	}
	if (asks.length > 0) {
		return { ...preview, asked: "", result: text, asks };
	}
	switch (stage) {
		case "grill":
		case "quick":
			return {
				...preview,
				result: recap.result,
				needs: [text, ...preview.needs].filter(Boolean),
			};
		case "review":
			return { ...preview, hasPictures: true };
		case "done":
			return {
				...preview,
				result: text || recap.result,
				note: SAYS_NOTHING_LEFT.test(text) ? "" : "Nothing left for you.",
			};
		case "running":
		case "peek": {
			const { tag } = splitTag(name);
			const finish = finishIn(finishMinutes(tag, now));
			return {
				...preview,
				result: text || recap.result,
				note:
					finish.replace(/^done/, "Done") ||
					(text ? "" : "It hasn't said anything yet."),
				noteTime: finish && shortTag(tag).finish,
				hasPictures: stage === "peek",
			};
		}
		default:
			return { ...preview, result: text || recap.result };
	}
}
