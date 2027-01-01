import type { FleetAsk, FleetSaid } from "shared/types/fleet-said";
import { finishMinutes } from "../orderSidebar";
import { STAGE_ICON, type Stage } from "../queue";
import { shortTag, splitTag, type TagTone } from "../rowName";
import { plain, saidLine } from "../saidLine";
import { finishIn } from "../stageTime";

export interface SessionCard {
	stage: Stage;
	icon: string;
	title: string;
	/** Beside the title: how long it has waited, or when it finishes. "" to show the reply's age. */
	time: string;
	tone: TagTone;
	/** The reply's closing words; "" where `asks` say it all. */
	text: string;
	asks: readonly FleetAsk[];
	/** What the quick answer sends, or null where a yes would answer nothing. */
	quick: { label: string; text: string } | null;
	canReply: boolean;
	asked: string;
	unverified: string;
	/** What the reply says before `text`; "" where `asks` say it all. */
	above: string;
}

interface SessionFacts {
	name: string;
	rowStage: Stage;
	said: FleetSaid | null;
	now?: number;
}

export const STAGE_TITLE: Record<Stage, string> = {
	grill: "Grill",
	quick: "Quick",
	review: "Review",
	peek: "Peek",
	running: "Working",
	scheduled: "Scheduled",
	done: "Done",
	later: "Parked",
};
const ASKS: ReadonlySet<Stage> = new Set(["grill", "quick"]);

function timeOf(
	stage: Stage,
	name: string,
	isWorking: boolean,
	now: number,
): { time: string; tone: TagTone } {
	const { tag } = splitTag(name);
	const { head, tone } = shortTag(tag);
	if (head === "limit") return { time: "usage limit", tone };
	if (tone === "waited") {
		// The tag of the question the user just answered stays on the name for a moment.
		const waits =
			head &&
			!isWorking &&
			stage !== "done" &&
			stage !== "scheduled" &&
			stage !== "later";
		return { time: waits ? `waiting ${head}` : "", tone };
	}
	if (tone === "late") return { time: head, tone };
	return { time: finishIn(finishMinutes(tag, now)) || `${head} left`, tone };
}

/** Whether the card has every question the reply asks, by their numbers. */
function hasEveryAsk(asks: readonly FleetAsk[], line: string): boolean {
	const named = [...line.matchAll(/\bQ(\d+)/g)].map(([, n]) => Number(n));
	const last = Math.max(...named, 0);
	return (
		asks.length > 0 &&
		asks.every(({ n }, index) => n === asks[0].n + index) &&
		asks[asks.length - 1].n >= last &&
		asks[0].n <= Math.min(...named, asks[0].n)
	);
}

/** What a session's hover card says and offers, by the stage it's in. */
export function sessionCard({
	isReachable = true,
	isChoosing = false,
	...session
}: SessionFacts & {
	/** False while its Mac doesn't answer, so no answer could reach it. */
	isReachable?: boolean;
	/** True while a permission or a choice is up in its chat, which text can't answer. */
	isChoosing?: boolean;
}): SessionCard {
	const card = cardOf(session);
	if (isChoosing) {
		return {
			...card,
			text: "It's waiting on a choice in the chat",
			asks: [],
			above: "",
			quick: null,
			canReply: false,
		};
	}
	return isReachable ? card : { ...card, quick: null, canReply: false };
}

function cardOf({
	name,
	rowStage,
	said,
	now = Date.now(),
}: SessionFacts): SessionCard {
	const line = saidLine(said?.line ?? "");
	const isWorking = said?.kind === "submit";
	const stage = isWorking ? "running" : (line.stage ?? rowStage);
	const card: SessionCard = {
		stage,
		icon: STAGE_ICON[stage],
		title: STAGE_TITLE[stage],
		...timeOf(stage, name, isWorking, now),
		text: line.text,
		asks: [],
		quick: null,
		canReply: said !== null && stage !== "running" && stage !== "peek",
		asked: said?.asked ?? "",
		unverified: said?.unverified ?? "",
		above: said?.kind === "stop" ? plain(said.above ?? "") : "",
	};
	if (said?.kind === "failed") {
		return {
			...card,
			icon: "⚠️",
			title: "Stopped",
			text: "Stopped on an API error",
			canReply: true,
		};
	}
	if (said?.kind !== "stop") return card;
	if (stage === "review") {
		return { ...card, quick: { label: "Good", text: "Looks good" } };
	}
	if (!ASKS.has(stage)) return card;
	const asks = said.asks ?? [];
	const isWhole = hasEveryAsk(asks, said.line);
	// A Grill closes on "say yes" without its questions, so no Yes unless the card shows them all.
	const takesYes =
		stage === "grill" || asks.length > 0
			? isWhole && (/\byes\b/i.test(said.line) || asks.every(({ rec }) => rec))
			: /\byes\b/i.test(said.line);
	return {
		...card,
		title:
			stage === "grill" && asks.length > 0
				? `${asks.length} question${asks.length === 1 ? "" : "s"}`
				: card.title,
		text: isWhole ? "" : card.text,
		above: isWhole ? "" : card.above,
		asks,
		quick: takesYes
			? { label: asks.length > 1 ? "Yes to all" : "Yes", text: "Yes" }
			: null,
	};
}
