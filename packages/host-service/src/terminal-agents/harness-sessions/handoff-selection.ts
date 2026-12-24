import {
	boundTranscriptText,
	omitted,
	TRANSCRIPT_TRUNCATION_NOTICE,
} from "@superset/shared/session-handoff";
import {
	type ConversationTurn,
	conversationText,
	isConversation,
	renderTurn,
	TURN_SEPARATOR,
} from "./conversation";
import { sliceEnd, sliceStart } from "./slice-text";
import type { HarnessRecord, HarnessTurn } from "./types";

export type HandoffSource =
	| { turns: HarnessTurn[]; reachedStart: true }
	| {
			turns: HarnessTurn[];
			reachedStart: false;
			/** Read from the head of the file, before the first of `turns`. */
			firstRequest?: ConversationTurn;
	  };

const GAP = `${TRANSCRIPT_TRUNCATION_NOTICE}${TURN_SEPARATOR}`;
/** Around the first request, the latest instruction and the latest reply. */
const MAX_GAPS = 4;
const MAX_NOTICE_CHARS = 2_000;
const MAX_EDITED_FILES = 20;

export function hasHandoffMaterial(
	turns: HarnessRecord[],
	maxChars: number,
): boolean {
	const conversation = turns.filter(isConversation);
	return (
		conversation.some((turn) => turn.kind === "user") &&
		conversation.some((turn) => turn.kind === "assistant") &&
		conversation.reduce(
			(sum, turn) => sum + render(turn, maxChars).length,
			0,
		) >= maxChars
	);
}

/** Keeps both ends: a long message opens with its ask and closes with its result. */
function clip(text: string, maxChars: number, what: string): string {
	if (text.length <= maxChars) return text;
	const marker = `\n${omitted(`middle of ${what}`)}\n`;
	const half = Math.floor((maxChars - marker.length) / 2);
	if (half < 1) return sliceStart(text, maxChars);
	return `${sliceStart(text, half)}${marker}${sliceEnd(text, half)}`;
}

function render(turn: ConversationTurn, maxChars: number): string {
	const limit =
		turn.kind === "notice" ? Math.min(MAX_NOTICE_CHARS, maxChars) : maxChars;
	return clip(renderTurn(turn), limit, "this message");
}

function renderOutcomes(
	{ turns, reachedStart }: HandoffSource,
	maxChars: number,
): string {
	const newestFirst = [...turns].reverse();
	const files = new Set(
		newestFirst.flatMap((turn) => (turn.kind === "edit" ? [turn.path] : [])),
	);
	const command = newestFirst.find((turn) => turn.kind === "command");
	const parts: string[] = [];
	if (files.size > 0) {
		const listed = [...files].slice(0, MAX_EDITED_FILES);
		if (!reachedStart || files.size > listed.length) {
			listed.push(omitted("older edits"));
		}
		parts.push(`Files edited, newest first:\n${listed.join("\n")}`);
	}
	if (command) {
		const outcome = command.failed ? "Last command (failed)" : "Last command";
		parts.push(`${outcome}: ${command.command}\n${command.output}`.trim());
	}
	return clip(parts.join(TURN_SEPARATOR), maxChars, "these outcomes");
}

/**
 * What another agent needs to continue a session. The first request, the
 * latest instruction, the latest reply, and the latest outcomes have reserved
 * room, because a long run of the agent's own messages would otherwise push
 * them out. The newest conversation fills what is left.
 */
export function selectHandoffText(
	source: HandoffSource,
	maxChars: number,
): string {
	const conversation = source.turns.filter(isConversation);
	if (conversation.length === 0) return "";
	const headRequest = source.reachedStart ? undefined : source.firstRequest;
	const smallShare = Math.floor(maxChars / 6);
	const largeShare = Math.floor(maxChars / 4);
	const outcomes = renderOutcomes(source, smallShare);

	if (source.reachedStart) {
		const whole = [conversationText(source.turns), outcomes]
			.filter(Boolean)
			.join(TURN_SEPARATOR);
		if (whole.length <= maxChars) return whole;
	}

	const kept = new Map<number, string>();
	let left = maxChars - MAX_GAPS * GAP.length;
	const keep = (index: number, limit: number): boolean => {
		const turn = conversation[index];
		if (!turn || kept.has(index)) return true;
		const text = render(turn, limit);
		if (text.length + TURN_SEPARATOR.length > left) return false;
		kept.set(index, text);
		left -= text.length + TURN_SEPARATOR.length;
		return true;
	};

	const opening =
		headRequest && !conversation.some((turn) => turn.text === headRequest.text)
			? render(headRequest, smallShare)
			: undefined;
	if (opening) left -= opening.length + TURN_SEPARATOR.length;
	if (outcomes) left -= outcomes.length + TURN_SEPARATOR.length;
	const kinds = conversation.map((turn) => turn.kind);
	keep(kinds.lastIndexOf("user"), largeShare);
	keep(kinds.lastIndexOf("assistant"), largeShare);
	if (source.reachedStart) {
		keep(kinds.indexOf("user"), smallShare);
	}
	for (let index = conversation.length - 1; index >= 0; index--) {
		if (!keep(index, largeShare)) break;
	}

	if (kept.size === 0) {
		return boundTranscriptText(conversationText(source.turns), maxChars);
	}

	const parts: string[] = opening ? [opening] : [];
	let previous = source.reachedStart ? -1 : Number.NaN;
	for (const index of [...kept.keys()].sort((a, b) => a - b)) {
		if (index !== previous + 1) parts.push(TRANSCRIPT_TRUNCATION_NOTICE);
		parts.push(kept.get(index) ?? "");
		previous = index;
	}
	if (previous !== conversation.length - 1) {
		parts.push(TRANSCRIPT_TRUNCATION_NOTICE);
	}
	if (outcomes) parts.push(outcomes);
	return boundTranscriptText(parts.join(TURN_SEPARATOR), maxChars);
}
