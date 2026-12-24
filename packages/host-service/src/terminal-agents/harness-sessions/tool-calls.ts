import { toCommandTurn } from "./command-turn";
import type { HarnessRecord, HarnessTurn } from "./types";

type ToolCall = Extract<HarnessRecord, { kind: "call" }>;

export interface ResolvedOutcomes {
	turns: HarnessTurn[];
	/** Whether the last command here is known to be the session's last. */
	commandSettled: boolean;
}

/**
 * Replaces each tool result with the command or edit it finished, so outcomes
 * are in the order they finished and not the order they started.
 */
export function resolveOutcomes(records: HarnessRecord[]): ResolvedOutcomes {
	const calls = new Map<string, ToolCall>();
	for (const record of records) {
		if (record.kind === "call") calls.set(record.id, record);
	}
	const turns: HarnessTurn[] = [];
	let commandSettled = false;
	for (const record of records) {
		if (record.kind === "call") continue;
		if (record.kind !== "result") {
			turns.push(record);
			if (record.kind === "command") commandSettled = true;
			continue;
		}
		const call = calls.get(record.id);
		if (!call) {
			commandSettled = false;
		} else if (call.command !== undefined) {
			turns.push(toCommandTurn(call.command, record.output, record.failed));
			commandSettled = true;
		} else if (call.path !== undefined && !record.failed) {
			turns.push({ kind: "edit", path: call.path });
		}
	}
	return { turns, commandSettled };
}
