import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type FleetRelaunch, FleetRelaunchBoard } from "./fleet-relaunch";

const NOW = 1_000;
const BUILD = { version: "2.1.0", commit: "abc" };

describe("FleetRelaunchBoard", () => {
	let dir: string;
	let board: FleetRelaunchBoard;
	let sent: (FleetRelaunch | null)[];
	let endings: (() => void)[];

	const stage = (name: string, build: object = BUILD) => {
		mkdirSync(join(dir, name, "app"), { recursive: true });
		writeFileSync(join(dir, name, "ready.json"), JSON.stringify(build));
	};
	const unstage = (name: string) =>
		rmSync(join(dir, name), { recursive: true });
	const write = (name: "ask" | "answer", value: object) =>
		writeFileSync(join(dir, `relaunch-${name}.json`), JSON.stringify(value));
	const stateAt = (nowS: number) => {
		board.scan(nowS);
		return sent.at(-1)?.state;
	};

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "fleet-relaunch-"));
		endings = [];
		writeFileSync(join(dir, "fleet-build.json"), '{"commits": 100}');
		board = new FleetRelaunchBoard({
			stagedDirs: [join(dir, "staged"), join(dir, "claimed")],
			askDir: dir,
			resourcesDir: dir,
			ask: (onEnd) => endings.push(onEnd),
		});
		sent = [];
		board.on("relaunch", (relaunch) => sent.push(relaunch));
	});
	afterEach(() => rmSync(dir, { recursive: true }));

	test("a build waits from the moment it is staged until it is in", () => {
		board.scan(NOW);
		stage("staged");
		board.scan(NOW);
		board.scan(NOW);
		unstage("staged");
		board.scan(NOW);
		expect(sent).toEqual([{ version: "2.1.0", state: "pending" }, null]);
	});

	test("it says how many commits the waiting build adds, and nothing for an older one", () => {
		stage("staged", { ...BUILD, commits: 112 });
		board.scan(NOW);
		stage("staged", { ...BUILD, commits: 90 });
		board.scan(NOW);
		expect(sent.map((relaunch) => relaunch?.changes)).toEqual([12, undefined]);
	});

	test("a build still being copied, or already swapped in, isn't waiting", () => {
		mkdirSync(join(dir, "staged", "app"), { recursive: true });
		stage("claimed");
		mkdirSync(join(dir, "claimed", "old.app"));
		board.scan(NOW);
		expect(sent).toEqual([]);
	});

	test("a click asks once and shows until Fleet's command ends", () => {
		board.ask(NOW);
		expect(endings).toHaveLength(0);
		stage("staged");
		board.ask(NOW);
		board.ask(NOW);
		expect(endings).toHaveLength(1);
		expect(sent.at(-1)?.state).toBe("asked");
		write("answer", { ...BUILD, n: 1, at: NOW, refused: "it didn't quit" });
		endings[0]?.();
		expect(sent.at(-1)).toEqual({
			version: "2.1.0",
			state: "refused",
			reason: "it didn't quit",
		});
		board.ask(NOW);
		expect(endings).toHaveLength(2);
	});

	test("an ask made elsewhere shows until it is answered or its command died", () => {
		stage("claimed");
		write("answer", { ...BUILD, n: 1, at: NOW, installed: "earlier" });
		write("ask", { n: 2, at: NOW });
		expect(stateAt(NOW + 900)).toBe("asked");
		expect(stateAt(NOW + 1_200)).toBe("pending");
	});

	test("a refusal shows for its own build, and 10 minutes after Fleet deleted it", () => {
		stage("staged", { ...BUILD, commit: "newer" });
		write("answer", { ...BUILD, n: 1, at: NOW, refused: "damaged" });
		expect(stateAt(NOW)).toBe("pending");
		unstage("staged");
		expect(stateAt(NOW)).toBe("dropped");
		board.ask(NOW);
		expect(endings).toHaveLength(0);
		expect(stateAt(NOW + 600)).toBeUndefined();
	});
});
