import { expect, test } from "bun:test";
import { terminalView } from "./terminalView";

test("remembers each terminal's view, and drops the oldest past a hundred", () => {
	terminalView.setChat("first", true);
	expect(terminalView.isChat("first")).toBe(true);
	expect(terminalView.isChat("other")).toBe(false);
	for (let n = 0; n < 100; n++) terminalView.setChat(`t${n}`, true);
	expect(terminalView.isChat("first")).toBe(false);
	terminalView.setChat("t99", false);
	expect(terminalView.isChat("t99")).toBe(false);
	const saved = JSON.parse(
		localStorage.getItem("fleet.terminalChatViews") ?? "[]",
	);
	expect(saved).toHaveLength(99);
});
