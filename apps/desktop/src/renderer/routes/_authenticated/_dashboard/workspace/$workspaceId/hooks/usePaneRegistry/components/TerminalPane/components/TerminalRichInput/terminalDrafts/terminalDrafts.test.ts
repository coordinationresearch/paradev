import { expect, test } from "bun:test";
import {
	addToDraft,
	draftOf,
	isTerminalDraftEmpty,
	sendingDraft,
} from "./terminalDrafts";

test("a draft is empty without text, files and messages on their way", () => {
	expect(isTerminalDraftEmpty("t1")).toBe(true);
	addToDraft("t1", "wait");
	expect(isTerminalDraftEmpty("t1")).toBe(false);
	expect(isTerminalDraftEmpty("t2")).toBe(true);
	draftOf("t1").textStore.set("");
	expect(isTerminalDraftEmpty("t1")).toBe(true);
	draftOf("t1").attachmentsStore.set([
		{ id: "a", type: "file", url: "data:,", mediaType: "text/plain" },
	]);
	expect(isTerminalDraftEmpty("t1")).toBe(false);
	draftOf("t1").attachmentsStore.set([]);
	const first = sendingDraft("t1");
	const second = sendingDraft("t1");
	first();
	expect(isTerminalDraftEmpty("t1")).toBe(false);
	second();
	expect(isTerminalDraftEmpty("t1")).toBe(true);
});
