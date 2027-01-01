import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	buildShown,
	dropOffer,
	dueRequests,
	mayClaim,
	type OpenedPage,
	openedBy,
	type PageOffer,
	PENDING_FOR_S,
	readOpened,
	readRanks,
	readRequests,
	readRules,
	readTypes,
	readWrote,
	requestsToOffer,
	writeShown,
} from "./fleet-upkeep";

function folder(files: Record<string, string> = {}): string {
	const dir = mkdtempSync(join(tmpdir(), "fleet-upkeep-"));
	mkdirSync(join(dir, "pages"));
	for (const [name, text] of Object.entries(files)) {
		writeFileSync(join(dir, name), text);
	}
	return dir;
}

describe("fleet-upkeep files", () => {
	test("reads one request per workspace file and skips bad ones", () => {
		const dir = folder({
			"pages/ws-a.json": JSON.stringify({ slug: "plan", at: 10 }),
			"pages/ws-b.json": JSON.stringify({ slug: null, at: 11 }),
			"pages/ws-c.json": "{not json",
			"pages/ws-d.json": JSON.stringify({ slug: "x" }),
			"pages/.lock": "",
		});
		expect(readRequests(dir).sort((a, b) => a.at - b.at)).toEqual([
			{ workspaceId: "ws-a", slug: "plan", at: 10 },
			{ workspaceId: "ws-b", slug: null, at: 11 },
		]);
	});

	test("reads a browser or file pane, and skips any address or path it can't open", () => {
		const web = { tool: "browser", url: "http://100.1.2.3:8791/x/" };
		const file = { tool: "file", path: "/w/a.md", line: 3 };
		const dir = folder({
			"pages/ws-a.json": JSON.stringify({ pane: web, at: 10 }),
			"pages/ws-b.json": JSON.stringify({
				pane: file,
				background: true,
				at: 11,
			}),
			"pages/ws-c.json": JSON.stringify({
				pane: { tool: "browser", url: "file:///etc/hosts" },
				at: 12,
			}),
			"pages/ws-d.json": JSON.stringify({
				pane: { tool: "browser", url: "javascript:alert(1)" },
				at: 13,
			}),
			"pages/ws-e.json": JSON.stringify({
				pane: { tool: "file", path: "a.md" },
				at: 14,
			}),
			"pages/ws-f.json": JSON.stringify({ pane: { tool: "changes" }, at: 15 }),
		});
		const requests = readRequests(dir).sort((a, b) => a.at - b.at);
		expect(requests).toEqual([
			{ workspaceId: "ws-a", at: 10, pane: web },
			{ workspaceId: "ws-b", at: 11, pane: file, background: true },
		] as typeof requests);
		expect(requests.map(openedBy)).toEqual([
			{ slug: null, opened: 10 },
			{ slug: null, opened: 11 },
		]);
	});

	test("no folder means no requests and no rules", () => {
		const dir = join(tmpdir(), "fleet-upkeep-missing-folder");
		expect(readRequests(dir)).toEqual([]);
		expect(readRules(dir)).toBeNull();
	});

	test("reads each workspace's type and skips rows it can't use", () => {
		const dir = folder({
			"types.json": JSON.stringify({
				at: 10,
				types: [
					{ id: "ws-a", host_id: "mac-a", type: "bug" },
					{ id: "ws-a", host_id: "mac-b", type: "plan" },
					{ id: "ws-c", type: "task" },
					{ id: "ws-d", host_id: "mac-a", type: "chore" },
					{ id: "", host_id: "mac-a", type: "bug" },
					{ host_id: "mac-a", type: "bug" },
					null,
				],
			}),
		});
		expect(readTypes(dir)).toEqual([
			{ id: "ws-a", hostId: "mac-a", type: "bug" },
			{ id: "ws-a", hostId: "mac-b", type: "plan" },
			{ id: "ws-c", hostId: null, type: "task" },
		]);
	});

	test("reads each question's rank, its wait in ms, and skips rows it can't use", () => {
		const rank = { id: "ws-a", host_id: "mac-a", score: 3, green: true };
		const ranks = [
			{ ...rank, since: 9.5 },
			{ ...rank, id: "ws-b", green: "yes", since: null },
			{ ...rank, score: "3" },
			{ ...rank, host_id: null },
			null,
		];
		const dir = folder({ "types.json": JSON.stringify({ types: [], ranks }) });
		expect(readRanks(dir)).toEqual([
			{ id: "ws-a", hostId: "mac-a", score: 3, green: true, since: 9500 },
			{ id: "ws-b", hostId: "mac-a", score: 3, green: false, since: null },
		]);
		expect(readRanks(folder({ "types.json": '{"types": []}' }))).toEqual([]);
	});

	test("reads when the user last wrote to each session in ms, and skips rows it can't use", () => {
		const wrote = [
			{ id: "ws-a", at: 9.5 },
			{ id: "ws-moved", at: 4, began: true },
			{ id: "ws-b", at: "9" },
			{ at: 9 },
			null,
		];
		const dir = folder({ "types.json": JSON.stringify({ types: [], wrote }) });
		expect(readWrote(dir)).toEqual([
			{ id: "ws-a", at: 9500 },
			{ id: "ws-moved", at: 4000, began: true },
		]);
		expect(readWrote(folder({ "types.json": '{"types": []}' }))).toEqual([]);
	});

	test.each([
		["missing", {}],
		["not JSON", { "types.json": "{not json" }],
		["not a list", { "types.json": JSON.stringify({ types: "bug" }) }],
	])("a types.json that is %s sorts nothing", (_, files) => {
		expect(readTypes(folder(files as Record<string, string>))).toEqual([]);
	});

	test("a request is due when newer than the last applied and under a day old", () => {
		const opened = new Map<string, OpenedPage>([
			["seen", { slug: "a", opened: 100 }],
		]);
		const now = 1000;
		expect(
			dueRequests(
				[
					{ workspaceId: "seen", slug: "a", at: 100 },
					{ workspaceId: "seen", slug: "b", at: 200 },
					{ workspaceId: "new", slug: null, at: 300 },
					{ workspaceId: "old", slug: "c", at: now - PENDING_FOR_S - 1 },
				],
				opened,
				now,
			).map((r) => `${r.workspaceId}:${r.at}`),
		).toEqual(["seen:200", "new:300"]);
	});

	test("a due request is offered once to a subscribed window, again when that window goes or a newer one comes", () => {
		const due = [{ workspaceId: "w", slug: "a", at: 200 }];
		const offers = new Map<string, PageOffer>([["w", { at: 200, target: 1 }]]);
		const ids = (list: { workspaceId: string; at: number }[]) =>
			list.map((r) => `${r.workspaceId}:${r.at}`);
		expect(ids(requestsToOffer(due, new Map(), () => true))).toEqual(["w:200"]);
		expect(ids(requestsToOffer(due, offers, (t) => t === 1))).toEqual([]);
		expect(ids(requestsToOffer(due, offers, () => false))).toEqual(["w:200"]);
		const newer = [{ workspaceId: "w", slug: "b", at: 300 }];
		expect(ids(requestsToOffer(newer, offers, () => true))).toEqual(["w:300"]);
	});

	test("a released or failed claim drops its offer, so the next scan offers it again", () => {
		const due = [{ workspaceId: "w", slug: "a", at: 200 }];
		const offers = new Map<string, PageOffer>([["w", { at: 200, target: 1 }]]);
		expect(requestsToOffer(due, offers, () => true)).toEqual([]);
		dropOffer(offers, { workspaceId: "w", at: 100 });
		expect(offers.has("w")).toBe(true);
		dropOffer(offers, { workspaceId: "w", at: 200 });
		expect(requestsToOffer(due, offers, () => true)).toEqual(due);
	});

	test("a claim wins only for the workspace's newest unopened request", () => {
		const requests = [{ workspaceId: "w", slug: "b", at: 300 }];
		const none = new Map<string, OpenedPage>();
		expect(mayClaim(requests, none, { workspaceId: "w", at: 300 }, 1000)).toBe(
			true,
		);
		// An older offer the window still holds: a newer request replaced it.
		expect(mayClaim(requests, none, { workspaceId: "w", at: 200 }, 1000)).toBe(
			false,
		);
		// Already applied, by this window or another.
		const opened = new Map([["w", { slug: "b", opened: 300 }]]);
		expect(
			mayClaim(requests, opened, { workspaceId: "w", at: 300 }, 1000),
		).toBe(false);
		expect(
			mayClaim(requests, none, { workspaceId: "other", at: 300 }, 1000),
		).toBe(false);
	});

	test("shown.json carries the process, and a restart reads back what was opened", () => {
		const dir = folder();
		writeShown(
			buildShown({
				running: true,
				nowS: 5,
				pid: 4400,
				started: "Sat Dec 19 04:12:09 2026",
				version: "2.0.21-fleet.3",
				opened: new Map([["ws-a", { slug: "plan", opened: 3 }]]),
				showing: new Map([
					["ws-a", true],
					["ws-b", false],
				]),
			}),
			dir,
		);
		const file = JSON.parse(readFileSync(join(dir, "shown.json"), "utf8"));
		expect(file).toEqual({
			upkeep: 1,
			at: 5,
			pid: 4400,
			started: "Sat Dec 19 04:12:09 2026",
			version: "2.0.21-fleet.3",
			panes: ["browser", "file"],
			pages: {
				"ws-a": { slug: "plan", opened: 3, showing: true },
				"ws-b": { slug: null, opened: null, showing: false },
			},
		});
		expect(readOpened(dir)).toEqual(
			new Map([["ws-a", { slug: "plan", opened: 3 }]]),
		);
	});

	test("a clean quit drops upkeep and keeps the pages", () => {
		const shown = buildShown({
			running: false,
			nowS: 9,
			pid: 1,
			started: "",
			version: "v",
			opened: new Map([["ws-a", { slug: null, opened: 3 }]]),
			showing: new Map(),
		});
		expect("upkeep" in shown).toBe(false);
		expect(shown.pages["ws-a"]?.opened).toBe(3);
	});

	test("a page no window reports is unknown, not closed", () => {
		const shown = buildShown({
			running: true,
			nowS: 9,
			pid: 1,
			started: "",
			version: "v",
			opened: new Map([["ws-a", { slug: "plan", opened: 3 }]]),
			showing: new Map(),
		});
		expect(shown.pages["ws-a"]?.showing).toBeNull();
	});
});
