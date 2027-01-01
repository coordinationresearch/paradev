import { displayText, type SessionSnapshot } from "@superset/chat/core";
import type { AgentMessage } from "@superset/chat/protocol";
import type { TranscriptRow } from "../transcriptRows";

export function responseMarkdown(
	snapshot: SessionSnapshot,
	ids: readonly string[],
) {
	return ids
		.map((id) => {
			const lines = displayText(snapshot, id).split(/\r\n?|\n/);
			let start = 0;
			let end = lines.length;
			while (start < end && !lines[start]?.trim()) start++;
			while (end > start && !lines[end - 1]?.trim()) end--;
			return lines.slice(start, end).join("\n");
		})
		.filter(Boolean)
		.join("\n\n");
}

export function replyFooters(rows: readonly TranscriptRow[]): TranscriptRow[] {
	const placed: TranscriptRow[] = [];
	const ids = new Set<string>();
	let last: AgentMessage | undefined;
	let running = false;
	let partial = false;
	let changedTurnId: string | undefined;
	let worked: Extract<TranscriptRow, { kind: "working" }> | undefined;

	function endTurn() {
		if (last && !running && (partial || last.completedAtMs !== undefined)) {
			if (worked) placed.splice(placed.lastIndexOf(worked), 1);
			placed.push({
				kind: "reply_footer",
				key: `reply_footer:${last.id}`,
				groupStart: false,
				item: last,
				replyIds: [...ids],
				partial,
				...(changedTurnId === undefined ? {} : { changedTurnId }),
				...(worked && { worked }),
			});
		}
		last = undefined;
		ids.clear();
		running = false;
		partial = false;
		changedTurnId = undefined;
		worked = undefined;
	}

	for (const row of rows) {
		const leadingStop =
			row.groupStart && row.kind === "turn_status" && row.userStop;
		if (leadingStop) partial = true;
		if (row.groupStart) endTurn();
		placed.push(row);
		if (row.kind === "working") {
			running = row.running;
			partial ||= row.stopped;
			if (!row.running && !row.groupStart) worked = row;
		}
		if (row.kind === "changed_files") changedTurnId = row.turnId;
		if (row.kind === "turn_status" && !leadingStop) partial = true;
		if (
			row.kind === "item" &&
			row.item.kind === "agent_message" &&
			!row.item.parentItemId
		) {
			last = row.item as AgentMessage;
			ids.add(last.id);
		}
	}
	endTurn();
	return placed;
}
