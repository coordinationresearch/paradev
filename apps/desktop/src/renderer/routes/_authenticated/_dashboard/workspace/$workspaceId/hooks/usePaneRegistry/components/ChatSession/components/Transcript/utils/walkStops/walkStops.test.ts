import { expect, test } from "bun:test";
import type { Item } from "@superset/chat/protocol";
import { ChatScript, outboxEntry, STORY_SESSION } from "../../fixtures";
import type { TranscriptRow } from "../transcriptRows";
import { nextOwn, walkStops } from "./walkStops";

const chat = new ChatScript({ ...STORY_SESSION, harness: "claude-acp" });
chat.turn();
const asked = chat.user("Why is the build slow?");
const told = chat.user(
	"<task-notification>\n<task-id>a</task-id>\n<status>completed</status>\n<summary>Done</summary>\n</task-notification>",
);
const tool = chat.tool({
	title: "bun run build",
	toolKind: "execute",
	toolName: "Bash",
});
const reply = chat.agent("The icons are drawn again every time.");
const snapshot = chat.snapshot();

const itemRow = (item: Item): TranscriptRow => ({
	kind: "item",
	key: `row-${item.id}`,
	groupStart: false,
	item,
});
const entry = outboxEntry("Then time it again.", "queued", "sent");
const rows: TranscriptRow[] = [
	itemRow(asked),
	itemRow(told),
	{
		kind: "working",
		key: "working",
		groupStart: false,
		startedAtMs: 0,
		completedAtMs: 1,
		running: false,
		stopped: false,
	},
	{
		kind: "tool_run",
		key: "run",
		groupStart: false,
		items: [tool],
		steps: [tool],
		defaultCollapsed: true,
	},
	itemRow(reply),
	{
		kind: "changed_files",
		key: "files",
		groupStart: false,
		turnId: "turn",
		files: [],
		calls: [],
		toolCallIds: [],
	},
	{
		kind: "reply_footer",
		key: "footer",
		groupStart: false,
		item: reply,
		replyIds: [reply.id],
		partial: false,
	},
	{ kind: "outbox", key: "waiting", groupStart: true, entry },
];
const stops = walkStops(rows, snapshot, () => false);

test("stops on messages and work, not on the lines around them", () => {
	expect(stops.map(({ key }) => key)).toEqual([
		`row-${asked.id}`,
		`row-${told.id}`,
		"run",
		`row-${reply.id}`,
		"waiting",
	]);
	expect(walkStops(rows, snapshot, () => true)).toHaveLength(6);
});

test("a reply is copied by its footer, and the user's message by itself", () => {
	const copies = stops.map(({ copyId }) => copyId);
	expect(copies[0]).toBe(asked.id);
	expect(copies[3]).toBe("footer");
});

test("jumps between the user's own messages", () => {
	expect(nextOwn(stops, stops.length, -1)).toBe(4);
	expect(nextOwn(stops, 4, -1)).toBe(0);
	expect(nextOwn(stops, 0, -1)).toBe(-1);
	expect(nextOwn(stops, 0, 1)).toBe(4);
});
