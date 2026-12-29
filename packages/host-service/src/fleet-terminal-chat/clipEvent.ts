import type { DurableEvent } from "@superset/chat/protocol";

/** A page crosses to another Mac, and one picture in a tool result can be megabytes. */
export const MAX_FIELD_CHARS = 12_000;
/** Copies of what `content` shows, which the chat only looks through for short fields. */
const MAX_RAW_CHARS = 2_000;

function clipped(value: unknown, max: number): unknown {
	if (typeof value === "string") {
		return value.length > max ? `${value.slice(0, max)}…` : value;
	}
	if (Array.isArray(value)) return value.map((entry) => clipped(entry, max));
	if (typeof value !== "object" || value === null) return value;
	return Object.fromEntries(
		Object.entries(value).map(([key, entry]) => [key, clipped(entry, max)]),
	);
}

/** The user's words and the agent's stay whole; what a tool took and gave is cut. */
export function clipEvent(event: DurableEvent): DurableEvent {
	if (event.type !== "item" || event.item.kind !== "tool_call") return event;
	const { content, rawInput, rawOutput, ...rest } = event.item as Record<
		string,
		unknown
	>;
	const item = {
		...rest,
		content: clipped(content, MAX_FIELD_CHARS),
		rawInput: clipped(rawInput, MAX_RAW_CHARS),
		rawOutput: clipped(rawOutput, MAX_RAW_CHARS),
	} as typeof event.item;
	return { ...event, item };
}
