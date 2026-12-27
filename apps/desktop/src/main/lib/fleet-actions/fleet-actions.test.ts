import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
		{ hostId: "h1", workspaceId: "w1", id: "7", label: "Read the notes" },
	]);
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
