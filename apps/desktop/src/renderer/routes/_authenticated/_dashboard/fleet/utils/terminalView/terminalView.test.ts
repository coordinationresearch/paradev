import { beforeEach, expect, test } from "bun:test";
import { terminalView } from "./terminalView";

const KEY = "fleet.terminalChatViews";

beforeEach(() => terminalView.choose(false));

test("one choice holds for every session, and is saved", () => {
	terminalView.choose(true);
	expect(terminalView.isChat("one")).toBe(true);
	expect(terminalView.isChat("another")).toBe(true);
	expect(localStorage.getItem(KEY)).toBe("chat");
	terminalView.choose(false);
	expect(terminalView.isChat("one")).toBe(false);
	expect(localStorage.getItem(KEY)).toBe("cli");
});

test("only the pane opened to answer something shows its terminal, until the user leaves it", () => {
	terminalView.choose(true);
	terminalView.showTerminal("asking");
	expect(terminalView.isChat("asking")).toBe(false);
	expect(terminalView.isChat("another")).toBe(true);
	expect(localStorage.getItem(KEY)).toBe("chat");
	terminalView.leave("asking");
	expect(terminalView.isChat("asking")).toBe(true);
});

test("Chat shows a pane opened for now as a chat again", () => {
	terminalView.choose(true);
	terminalView.showTerminal("asking");
	terminalView.choose(true);
	expect(terminalView.isChat("asking")).toBe(true);
});

test("a choice saved in another window holds here", () => {
	localStorage.setItem(KEY, "chat");
	terminalView.readAgain();
	expect(terminalView.isChat("one")).toBe(true);
});

test("the list of terminals an older build saved reads as the terminal", () => {
	terminalView.choose(true);
	localStorage.setItem(KEY, '["one"]');
	terminalView.readAgain();
	expect(terminalView.isChat("one")).toBe(false);
});
