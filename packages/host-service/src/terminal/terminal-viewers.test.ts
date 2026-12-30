import { describe, expect, test } from "bun:test";
import {
	isTerminalReply,
	parsePaneParams,
	TerminalViewers,
} from "./terminal-viewers.ts";

const seat = (
	viewers: TerminalViewers<string>,
	socket: string,
	viewer: string,
	pane = "1",
	dial = 1,
) => viewers.seat(socket, { viewer, pane, dial });

describe("TerminalViewers", () => {
	test("before anyone uses a window, every client on screen counts", () => {
		const viewers = new TerminalViewers<string>();
		seat(viewers, "a", "the user's");
		seat(viewers, "b", "other");
		expect(viewers.sizing(["a", "b", "phone"])).toEqual(["a", "b", "phone"]);
	});

	test("the window last used sets the size, with all its panes", () => {
		const viewers = new TerminalViewers<string>();
		seat(viewers, "left", "the user's", "1");
		seat(viewers, "right", "the user's", "2");
		seat(viewers, "other", "other");
		viewers.noteUse("other", 10);
		viewers.noteUse("left", 20);
		const all = ["left", "right", "other"];
		expect(viewers.sizing(all)).toEqual(["left", "right"]);
		expect(viewers.sizing(["other"])).toEqual(["other"]);
	});

	test("a window nobody used never takes the size once one was used", () => {
		const viewers = new TerminalViewers<string>();
		seat(viewers, "the user's", "the user's");
		seat(viewers, "idle", "other");
		viewers.noteUse("the user's", 10);
		viewers.remove("the user's");
		expect(viewers.sizing(["idle"])).toEqual([]);
	});

	test("an older use reported late changes nothing", () => {
		const viewers = new TerminalViewers<string>();
		seat(viewers, "the user's", "the user's");
		seat(viewers, "other", "other");
		viewers.noteUse("the user's", 20);
		viewers.noteUse("other", 10);
		viewers.noteUse("the user's", 5);
		expect(viewers.sizing(["the user's", "other"])).toEqual(["the user's"]);
	});

	test("a pane's new connection takes the old one's place", () => {
		const viewers = new TerminalViewers<string>();
		seat(viewers, "other", "other");
		viewers.noteUse("other", 10);
		seat(viewers, "old", "the user's", "1", 1);
		seat(viewers, "split", "the user's", "2", 1);
		viewers.noteUse("old", 20);
		expect(seat(viewers, "new", "the user's", "1", 2)).toEqual({
			superseded: false,
			replaced: "old",
		});
		expect(viewers.isIdentified("old")).toBe(false);
		expect(viewers.sizing(["other", "new"])).toEqual(["new"]);
	});

	test("an earlier connection that arrives late is turned away", () => {
		const viewers = new TerminalViewers<string>();
		seat(viewers, "new", "the user's", "1", 2);
		expect(seat(viewers, "late", "the user's", "1", 1)).toEqual({ superseded: true });
		expect(viewers.isIdentified("late")).toBe(false);
		expect(viewers.isIdentified("new")).toBe(true);
	});

	test("a test copy never sizes a terminal a person has open or used", () => {
		const viewers = new TerminalViewers<string>();
		seat(viewers, "the user's", "the user's");
		viewers.seat("copy", { viewer: "c", pane: "1", dial: 1, scripted: true });
		expect(viewers.sizing(["the user's", "copy"])).toEqual(["the user's"]);
		viewers.noteUse("copy", 10);
		expect(viewers.sizing(["the user's", "copy"])).toEqual(["the user's"]);
		// Nor while the user's pane is hidden, or gone.
		expect(viewers.sizing(["copy"])).toEqual([]);
		viewers.remove("the user's");
		expect(viewers.sizing(["copy"])).toEqual([]);
	});

	test("a test copy sizes only a terminal of its own", () => {
		const copy = { viewer: "c", pane: "1", dial: 1, scripted: true };
		const own = new TerminalViewers<string>();
		own.seat("copy", copy);
		expect(own.sizing(["copy"])).toEqual(["copy"]);
		const real = new TerminalViewers<string>({ existing: true });
		real.seat("copy", copy);
		expect(real.sizing(["copy"])).toEqual([]);
		expect(real.sizing(["copy", "phone"])).toEqual(["phone"]);
	});

	test("clients that don't say who they are each count alone", () => {
		const viewers = new TerminalViewers<string>();
		viewers.noteUse("phone", 10);
		viewers.noteUse("cli", 20);
		expect(viewers.sizing(["phone", "cli"])).toEqual(["cli"]);
	});
});

describe("parsePaneParams", () => {
	const query = { viewer: "v", pane: "p", dial: "3", cols: "120", rows: "30" };

	test("reads whether a script drives the window", () => {
		const scripted = (value?: string) =>
			parsePaneParams({ ...query, scripted: value })?.identity.scripted;
		expect(scripted("1")).toBe(true);
		expect(scripted()).toBeUndefined();
	});

	test("reads a pane and its size", () => {
		const identity = { viewer: "v", pane: "p", dial: 3 };
		expect(parsePaneParams(query)).toEqual({
			identity,
			dims: { cols: 120, rows: 30 },
		});
		expect(parsePaneParams({ ...query, rows: undefined })).toEqual({
			identity,
			dims: null,
		});
		expect(parsePaneParams({ ...query, cols: "NaN" })?.dims).toBeNull();
	});

	test("is null for a client that doesn't say", () => {
		expect(parsePaneParams({})).toBeNull();
		expect(parsePaneParams({ ...query, viewer: "" })).toBeNull();
		expect(parsePaneParams({ ...query, pane: "p".repeat(65) })).toBeNull();
		expect(parsePaneParams({ ...query, dial: "-1" })).toBeNull();
	});
});

describe("isTerminalReply", () => {
	test("is true for what a terminal answers by itself", () => {
		for (const reply of [
			"\x1b[?1;2c",
			"\x1b[>0;276;0c",
			"\x1b[0n",
			"\x1b[12;40R",
			"\x1b[?12;40R",
			"\x1b[?2026;2$y",
			"\x1b[?0u",
			"\x1b[8;30;120t",
			"\x1b[I",
			"\x1b[O",
			"\x1b]11;rgb:1a1a/1b1b/1c1c\x1b\\",
			"\x1b]10;rgb:ffff/ffff/ffff\x07",
			"\x1bP1$r0m\x1b\\",
			"\x1b_Gi=1;OK\x1b\\",
			"\x1b[?1;2c\x1b[12;40R",
		]) {
			expect([reply, isTerminalReply(reply)]).toEqual([reply, true]);
		}
	});

	test("is false for keys, pastes and the mouse", () => {
		for (const typed of [
			"",
			"x",
			"\r",
			"\x1b",
			"\x1b]",
			"\x1b[A",
			"\x1b[1;5C",
			"\x1b[13;2u",
			"\x1b[200~hello\x1b[201~",
			"\x1b[<0;10;5M",
			"\x1b[?1;2cx",
		]) {
			expect([typed, isTerminalReply(typed)]).toEqual([typed, false]);
		}
	});
});
