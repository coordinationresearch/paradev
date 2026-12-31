import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FleetActionBoard } from "./fleet-actions";
import type { FleetWords } from "./fleet-words";

const NOW = 1_800_000_000;
const HASH = "b".repeat(64);
const WORDS = [
	"  Hi Maya,\n\n\tsee you at six 🙂 ",
	"Bring the <b>blue</b> one",
];
const SHOWING = {
	v: 1,
	host_id: "h1",
	ws: "w1",
	id: "7",
	at: NOW,
	state: "ready",
	person: "Maya",
	network: "Signal",
	words: WORDS,
	files: ["plan.pdf"],
	sha256: HASH,
	can_send: true,
};

const LOGS = ["log", "info", "warn", "error", "debug"] as const;
const logs = LOGS.map((name) => spyOn(console, name));
const boards: FleetActionBoard[] = [];
beforeEach(() => {
	for (const log of logs) log.mockClear();
});
afterEach(() => {
	for (const board of boards.splice(0)) board.stop();
	for (const log of logs) expect(log).not.toHaveBeenCalled();
});

function made() {
	const dir = mkdtempSync(join(tmpdir(), "fleet-words-"));
	const clock = { now: NOW };
	const board = new FleetActionBoard(dir, () => clock.now * 1000);
	boards.push(board);
	const file = join(dir, "showing.json");
	const write = (text: string) => writeFileSync(file, text);
	const show = (rest: object = {}) =>
		write(JSON.stringify({ ...SHOWING, ...rest }));
	return { board, clock, file, write, show };
}

test("the words come back exactly as they were written", () => {
	const at = made();
	at.show();
	expect(at.board.currentWords()).toEqual({
		hostId: "h1",
		workspaceId: "w1",
		id: "7",
		at: NOW,
		state: "ready",
		person: "Maya",
		network: "Signal",
		words: WORDS,
		files: ["plan.pdf"],
		sha256: HASH,
		canSend: true,
		note: "",
	});
});

test("words that only a card asked for say so", () => {
	const at = made();
	at.show({ held: true });
	expect(at.board.currentWords()?.isHeld).toBe(true);
	at.show({ held: false });
	expect(at.board.currentWords()).not.toHaveProperty("isHeld");
});

test("words on their way have nothing but a state", () => {
	const at = made();
	const { v, host_id, ws, id, at: time } = SHOWING;
	at.write(JSON.stringify({ v, host_id, ws, id, at: time, state: "loading" }));
	expect(at.board.currentWords()).toMatchObject({
		state: "loading",
		words: [],
		sha256: "",
		canSend: false,
	});
});

test("a hash of any form comes back as it is", () => {
	const at = made();
	at.show({ sha256: "v2:Sample+hash/7=" });
	expect(at.board.currentWords()?.sha256).toBe("v2:Sample+hash/7=");
});

test("words without a yes need no hash, and keep their note", () => {
	const at = made();
	at.show({ sha256: "", can_send: false, note: "It went before." });
	expect(at.board.currentWords()).toMatchObject({
		state: "ready",
		canSend: false,
		note: "It went before.",
	});
});

test.each([
	["damaged", '{"v":1,"words":["See you'],
	["from another version", JSON.stringify({ ...SHOWING, v: 2 })],
	["in a state nobody knows", JSON.stringify({ ...SHOWING, state: "new" })],
	["without a hash", JSON.stringify({ ...SHOWING, sha256: undefined })],
	["with a bad hash", JSON.stringify({ ...SHOWING, sha256: "See you" })],
	["with damaged words", JSON.stringify({ ...SHOWING, words: ["Hi", 7] })],
	[
		"too large",
		JSON.stringify({ ...SHOWING, words: ["a".repeat(256 * 1024)] }),
	],
])("a file that is %s is no view", (_, text) => {
	const at = made();
	at.show();
	expect(at.board.currentWords()).not.toBeNull();
	at.write(text);
	expect(at.board.currentWords()).toBeNull();
});

test.each([
	["loading", 120],
	["ready", 120],
	["changed", 120],
	["refused", 120],
	["error", 120],
	["sending", 300],
	["sent", 300],
	["unsure", 300],
])("%s words that the launcher left behind go after %i s", (state, life) => {
	const at = made();
	const sent: string[] = [];
	at.show({ state, can_send: state === "ready" });
	at.clock.now = NOW + life;
	expect(at.board.currentWords()?.state).toBe(state as never);
	at.board.on("words", (words: FleetWords | null) =>
		sent.push(words?.state ?? "gone"),
	);
	at.clock.now += 1;
	at.board.scan();
	expect(sent).toEqual(["gone"]);
});

test("each change is emitted once, and a missing file is no view", () => {
	const at = made();
	const sent: (string | undefined)[] = [];
	at.board.on("words", (words: FleetWords | null) => sent.push(words?.state));
	expect(at.board.currentWords()).toBeNull();
	at.show();
	at.board.scan();
	at.board.scan();
	at.show({ state: "sending" });
	at.board.scan();
	rmSync(at.file);
	at.board.scan();
	expect(sent).toEqual(["ready", "sending", undefined]);
});
