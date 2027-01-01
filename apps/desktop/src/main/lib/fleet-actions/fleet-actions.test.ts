import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { nextAction } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetActions";
import { type FleetAction, FleetActionBoard } from "./fleet-actions";

const boards: FleetActionBoard[] = [];
afterEach(() => {
	for (const board of boards.splice(0)) board.stop();
});

function made() {
	const dir = mkdtempSync(join(tmpdir(), "fleet-actions-"));
	const board = new FleetActionBoard(dir);
	boards.push(board);
	const write = (text: string) => writeFileSync(join(dir, "board.json"), text);
	return { dir, board, write };
}

const record = {
	v: 1,
	id: "7",
	ws: "w1",
	kind: "url",
	label: "Read the notes",
	args: { url: "https://example.com" },
	at: 1,
	token: "secret",
};
const entry = (ws: string, live: object | null) => ({
	key: { host: "h1", ws },
	entry: { ...(live ? { record: live } : {}), at: 1, seen: 1 },
});
const board = (...entries: object[]) =>
	JSON.stringify({ v: 1, entries, opened: [] });

test("live actions come back without the rest of their record", () => {
	const at = made();
	at.write(board(entry("w1", record), entry("w2", null)));
	expect(at.board.current()).toEqual([
		{
			...{ hostId: "h1", workspaceId: "w1", id: "7" },
			...{ label: "Read the notes", kind: record.kind },
		},
	]);
});

test("only a Draft in the app has words", () => {
	const at = made();
	const from = (ws: string, more: object) =>
		entry(ws, { ...record, ws, ...more });
	at.write(
		board(
			from("w1", { kind: "peer", request: "r1" }),
			from("w2", { kind: "peer" }),
			from("w3", { kind: "url", request: "r1" }),
			from("w4", { kind: "peer", request: 7 }),
		),
	);
	expect(at.board.current().map(({ hasWords }) => hasWords)).toEqual([
		true,
		undefined,
		undefined,
		undefined,
	]);
});

test("the terminal that asked is read, and a bad one leaves the action", () => {
	const at = made();
	const from = (ws: string, terminal: unknown) =>
		entry(ws, { ...record, ws, terminal });
	at.write(board(from("w1", "t1"), from("w2", 7), from("w3", null)));
	expect(at.board.current().map(({ terminal }) => terminal)).toEqual([
		"t1",
		undefined,
		undefined,
	]);
});

const item = (id: string, rest: object = {}) => ({
	id,
	ws: "w1",
	kind: "url",
	label: `Item ${id}`,
	args: {},
	at: 1,
	state: "open",
	opened_at: null,
	asked_at: 1,
	...rest,
});

/** The list's top repeats its first item, as `act` writes it. */
const list = (...items: { id: string; label: string }[]) => ({
	...record,
	id: items[0]?.id,
	label: items[0]?.label,
	items,
});

test("a list keeps its order and its done items", () => {
	const at = made();
	const done = item("9", { state: "done", opened_at: 5 });
	at.write(
		board(entry("w1", list(item("7", { terminal: "t1", asked_at: 3 }), done))),
	);
	const at1 = { hostId: "h1", workspaceId: "w1", kind: "url" };
	expect(at.board.current()).toEqual([
		{ ...at1, id: "7", label: "Item 7", terminal: "t1", askedAt: 3000 },
		{ ...at1, id: "9", label: "Item 9", isOpened: true, isDone: true },
	]);
});

test("each damaged item is skipped alone", () => {
	const at = made();
	const damaged = [
		null,
		"8",
		item("8", { label: 8 }),
		item("8", { kind: undefined }),
		item("8", { args: undefined }),
		item("8", { at: "1" }),
		item("8", { ws: "w2" }),
		item("8", { cleared: true }),
		item("x8"),
		item("7", { label: "Twice" }),
	] as ReturnType<typeof item>[];
	at.write(board(entry("w1", list(item("7"), ...damaged, item("9")))));
	expect(at.board.current().map(({ label }) => label)).toEqual([
		"Item 7",
		"Item 9",
	]);
});

test("the record's own fields stand in for its damaged next item", () => {
	const at = made();
	const items = [item("6"), { id: "7", label: 7 }];
	const { kind: _, ...unread } = record;
	at.write(
		board(
			entry("w1", { ...record, items }),
			entry("w2", { ...unread, ws: "w2", items: [item("5", { ws: "w2" })] }),
		),
	);
	expect(at.board.current().map(({ label }) => label)).toEqual([
		"Read the notes",
		"Item 6",
	]);
});

test("an item another workspace asked for has no terminal", () => {
	const at = made();
	const other = item("7", { terminal: "t1", elsewhere: true });
	at.write(board(entry("w1", list(other))));
	expect(at.board.current()[0]?.terminal).toBeUndefined();
});

test("an item is marked opened by its own Mac, or by what the launcher opened or showed", () => {
	const at = made();
	const items = [
		item("1"),
		item("2", { opened_at: 90 }),
		item("3", { state: "opened" }),
		item("4", { opened_at: undefined }),
		item("5", { kind: "step" }),
	];
	const whole = JSON.parse(board(entry("w1", list(...items))));
	const opened = ["h1|w1|4", "h1|w2|1", "h2|w1|1"];
	at.write(JSON.stringify({ ...whole, opened, shown: ["h1|w1|5"] }));
	const marked = at.board.current().filter(({ isOpened }) => isOpened);
	expect(marked.map(({ id }) => id)).toEqual(["2", "3", "4", "5"]);
});

test.each([
	["the launcher's next item", { next: { "h1|w1": "4" } }, "4", true],
	["one the user opened before", { next: { "h1|w1": "1" } }, "1", true],
	["the first live one when it's done", { next: { "h1|w1": "2" } }, "1", false],
	["the first live one when it's gone", { next: { "h1|w1": "9" } }, "1", false],
	["the first live one with none here", { next: { "h2|w1": "4" } }, "1", false],
	["the first live one with none at all", { next: {} }, "1", false],
	["the first live one with a damaged next", { next: ["4"] }, "1", true],
	["the first live one from an old launcher", {}, "1", true],
])("the row names %s", (_, rest, expected, hasKey) => {
	const at = made();
	const items = [
		item("1", { state: "opened", opened_at: 5 }),
		item("2", { state: "done" }),
		item("3"),
		item("4"),
	];
	const whole = JSON.parse(board(entry("w1", list(...items))));
	at.write(JSON.stringify({ ...whole, ...rest }));
	const named = nextAction(at.board.current());
	expect(named?.id).toBe(expected);
	expect(!named?.isKeyless).toBe(hasKey);
});

test("a change of the launcher's next item alone is emitted", () => {
	const at = made();
	const whole = JSON.parse(board(entry("w1", list(item("1"), item("2")))));
	const sent: (string | undefined)[] = [];
	at.board.on("actions", (actions: FleetAction[]) =>
		sent.push(actions.find(({ isNext }) => isNext)?.id),
	);
	for (const next of ["1", "2"]) {
		at.write(JSON.stringify({ ...whole, next: { "h1|w1": next } }));
		at.board.scan();
	}
	expect(sent).toEqual(["1", "2"]);
});

test("a change is emitted once, and a damaged board changes nothing", () => {
	const at = made();
	const sent: FleetAction[][] = [];
	at.board.on("actions", (actions) => sent.push(actions));
	expect(at.board.current()).toEqual([]);
	at.write(board(entry("w1", record)));
	at.board.scan();
	at.board.scan();
	expect(sent).toHaveLength(1);
	for (const bad of ["", "{", JSON.stringify({ v: 2, entries: [] })]) {
		at.write(bad);
		expect(at.board.current()).toHaveLength(1);
	}
	rmSync(join(at.dir, "board.json"));
	expect(at.board.current()).toEqual([]);
});
