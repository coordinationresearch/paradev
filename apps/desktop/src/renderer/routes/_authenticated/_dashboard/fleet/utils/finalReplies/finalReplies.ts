import type { TimelineEntry, TurnGroup } from "@superset/chat/core";
import type { Item, ToolCall } from "@superset/chat/protocol";

const WORK = new Set(["agent_message", "reasoning", "tool_call"]);

/** One line for work with a tool call in it; replies alone stay as they are. */
function workLine(entries: TimelineEntry[]): TimelineEntry[] {
	const steps: Item[] = entries.flatMap((entry) =>
		entry.kind === "tool_run" ? entry.items : [entry.item],
	);
	const items = steps.filter((step): step is ToolCall => {
		return step.kind === "tool_call";
	});
	return items.length > 0 ? [{ kind: "tool_run", items, steps }] : entries;
}

function folded(group: TurnGroup): TurnGroup {
	const { turn, entries } = group;
	if (!turn || turn.status === "running") return group;
	const reply = entries.findLastIndex(
		(entry) => entry.kind === "item" && entry.item.kind === "agent_message",
	);
	const shown: TimelineEntry[] = [];
	let work: TimelineEntry[] = [];
	for (const [index, entry] of entries.entries()) {
		const isWork =
			entry.kind === "tool_run" ||
			(entry.kind === "item" && WORK.has(entry.item.kind));
		if (isWork && index !== reply) {
			work.push(entry);
			continue;
		}
		shown.push(...workLine(work), entry);
		work = [];
	}
	return { ...group, entries: [...shown, ...workLine(work)] };
}

const drawn = new WeakMap<TurnGroup, TurnGroup>();

/**
 * Each finished turn as the user's message, one line of work and the last reply (the
 * A turn still running stays open.
 */
export function finalReplies(groups: readonly TurnGroup[]): TurnGroup[] {
	return groups.map((group) => {
		const known = drawn.get(group) ?? folded(group);
		drawn.set(group, known);
		return known;
	});
}
