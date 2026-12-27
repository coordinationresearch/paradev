import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type FleetAsk, FleetAskBoard } from "./fleet-asks";

const NOW = 1_800_000_000_000;
const boards: FleetAskBoard[] = [];
afterEach(() => {
	for (const board of boards.splice(0)) board.stop();
});

function made() {
	const dir = mkdtempSync(join(tmpdir(), "fleet-asks-"));
	const clock = { now: NOW };
	const board = new FleetAskBoard(dir, () => clock.now);
	boards.push(board);
	const write = (text: string) => writeFileSync(join(dir, "board.json"), text);
	return { dir, clock, board, write };
}

const ask: FleetAsk = {
	hostId: "h1",
	workspace: "w1",
	terminal: "t1",
	id: "q1",
	hash: "a1",
	ask: "Ship the blue icon?",
	recommendation: "Yes, ship it",
};
const board = (asks: object[], at = NOW / 1000) =>
	JSON.stringify({ v: 1, at, asks });

test("each question comes back with what a press needs, and nothing more", () => {
	const at = made();
	at.write(
		board([
			{ ...ask, later: "field" },
			{ ...ask, recommendation: " " },
		]),
	);
	expect(at.board.current()).toEqual([ask]);
});

test("a board over five minutes old lists nothing, with no new write", () => {
	const at = made();
	const sent: FleetAsk[][] = [];
	at.board.on("asks", (asks) => sent.push(asks));
	at.write(board([ask]));
	expect(at.board.current()).toEqual([ask]);
	at.clock.now = NOW + 5 * 60_000;
	expect(at.board.current()).toEqual([ask]);
	at.clock.now += 1;
	at.board.scan();
	at.board.scan();
	expect(sent).toEqual([[ask], []]);
});

test("no board or another version lists nothing", () => {
	const at = made();
	expect(at.board.current()).toEqual([]);
	at.write(JSON.stringify({ v: 2, at: NOW / 1000, asks: [ask] }));
	expect(at.board.current()).toEqual([]);
});

test("a damaged board keeps the last questions only until they grow old", () => {
	const at = made();
	at.write(board([ask]));
	at.board.scan();
	at.write("{");
	expect(at.board.current()).toEqual([ask]);
	at.clock.now = NOW + 5 * 60_000 + 1;
	expect(at.board.current()).toEqual([]);
});

test("a board too big to be one isn't read", () => {
	const at = made();
	at.write(board([{ ...ask, recommendation: "x".repeat(1024 * 1024) }]));
	expect(at.board.current()).toEqual([]);
});

test("removing the board removes its questions", () => {
	const at = made();
	at.write(board([ask]));
	expect(at.board.current()).toEqual([ask]);
	rmSync(join(at.dir, "board.json"));
	expect(at.board.current()).toEqual([]);
});
