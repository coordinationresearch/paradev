import { expect, test } from "bun:test";
import type { DurableEvent, ToolCall } from "@superset/chat/protocol";
import { clipEvent, MAX_FIELD_CHARS } from "./clipEvent";

test("a long command keeps the end of its output, and other tools keep their start", () => {
	const long = `the start${"x".repeat(MAX_FIELD_CHARS)}the end`;
	const event = clipEvent({
		type: "item",
		turnId: "turn",
		item: {
			id: "call",
			kind: "tool_call",
			content: [
				{ type: "terminal", command: "make", output: long },
				{ type: "text", text: long },
			],
		},
	} as unknown as DurableEvent);
	if (event.type !== "item") throw new Error("no item");
	const [terminal, text] = (event.item as ToolCall).content;
	if (terminal?.type !== "terminal" || text?.type !== "text")
		throw new Error("wrong content");
	expect(terminal.output).toHaveLength(MAX_FIELD_CHARS);
	expect(terminal.output.endsWith("the end")).toBe(true);
	expect(terminal.truncated).toBe(true);
	expect(text.text.startsWith("the start")).toBe(true);
});
