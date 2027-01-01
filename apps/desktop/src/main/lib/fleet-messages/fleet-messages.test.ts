import { describe, expect, test } from "bun:test";
import { findInLines, searchableWords, toLines } from "./find-messages";
import { FleetMessages, parseListing, promptsCommand } from "./fleet-messages";

const HERE = { hostId: "here", name: "Here", ssh: null };
const AWAY = { hostId: "away", name: "Away", ssh: "away" };
const WORKSPACES = [
	{ id: "a", hostId: "here" },
	{ id: "b", hostId: "away" },
	{ id: "both", hostId: "away" },
	{ id: "cloud", hostId: "sandbox" },
];
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function listing(
	rows: Record<string, string>,
	said: Record<string, string> = {},
) {
	return JSON.stringify({ v: 1, rows, said });
}

describe("findInLines", () => {
	const lines = [
		...toLines("first ask\nSee the 🦊 Wizardry account", true),
		...toLines("the account wizard works", false),
	];

	test("finds the start of a word and shows the user's line first", () => {
		expect(findInLines(lines, ["wiz"])).toEqual({
			found: ["wiz"],
			fromUser: true,
			before: "See the 🦊 ",
			match: "Wizardry",
			after: " account",
		});
		expect(findInLines(lines, ["izard"])).toBeNull();
		expect(findInLines(lines, ["works"])?.fromUser).toBe(false);
	});

	test("collects words across lines and shows the line with the most", () => {
		const hit = findInLines(lines, ["first", "works", "account"]);
		expect(hit?.found.sort()).toEqual(["account", "first", "works"]);
		expect(hit?.fromUser).toBe(false);
	});

	test("finds a word beside a letter that grows in lower case", () => {
		const hit = findInLines(toLines("İstanbul Wizard setup", true), ["wizard"]);
		expect([hit?.before, hit?.match]).toEqual(["İstanbul ", "Wizard"]);
		const city = toLines("in İstanbul", true);
		expect(findInLines(city, searchableWords("İstanbul"))?.match).toBe(
			"İstanbul",
		);
		expect(findInLines(city, ["ist"])?.match).toBe("İstanbul");
	});

	test("reads a letter outside the basic plane as one", () => {
		const lines = toLines("the 𐐨abc 🦊wizard", true);
		expect(findInLines(lines, ["abc"])).toBeNull();
		expect(findInLines(lines, ["𐐨abc"])?.match).toBe("𐐨abc");
		expect(findInLines(lines, ["wiz"])?.match).toBe("wizard");
	});

	test("cuts a long line at spaces", () => {
		const long = `${"word ".repeat(40)}wizard ${"word ".repeat(40)}`;
		const hit = findInLines(toLines(long, true), ["wizard"]);
		expect(hit?.before.startsWith("…word")).toBe(true);
		expect(hit?.after.endsWith("word…")).toBe(true);
		expect(hit?.after.length).toBeLessThan(115);
	});
});

test("short words and sentences aren't looked for", () => {
	expect(searchableWords("wi Wiz wiz")).toEqual(["wiz"]);
	expect(
		searchableWords("one two three four five six seven eight nine"),
	).toEqual([]);
});

test("runs the hook here, or over ssh on another Mac", () => {
	expect(promptsCommand(null)[1].at(-1)).toBe("prompts");
	expect(promptsCommand("mac64")[1].slice(-2)).toEqual([
		"mac64",
		"/usr/bin/python3 .claude/hooks/session-stage.py prompts",
	]);
	expect(() => parseListing("{}")).toThrow();
});

test("a former name is found and shown before any message", () => {
	const lines = parseListing(
		JSON.stringify({
			rows: { a: "sort by priority" },
			names: { a: "🔲 Grid\n🏷️ Label priority", b: "🔲 Grid" },
		}),
	);
	expect(findInLines(lines.get("a") ?? [], ["priority"])).toEqual({
		found: ["priority"],
		fromUser: false,
		isFormerName: true,
		before: "🏷️ Label ",
		match: "priority",
		after: "",
	});
	expect(findInLines(lines.get("b") ?? [], ["grid"])?.isFormerName).toBe(true);
	expect(findInLines(lines.get("a") ?? [], ["label", "prio"])).toMatchObject({
		before: "🏷️ ",
		match: "Label priority",
		after: "",
	});
});

describe("FleetMessages", () => {
	test("reads every Mac once, then answers from memory", async () => {
		let now = 0;
		const read: string[] = [];
		const messages = new FleetMessages(
			async () => [HERE, AWAY],
			async ({ hostId }) => {
				read.push(hostId);
				return hostId === "here"
					? listing({ a: "wizard steps", both: "an old wizard", c: "a wizard" })
					: listing({ both: "a wizard" }, { b: "the wizard is done" });
			},
			() => now,
		);
		const first = await messages.search("", WORKSPACES);
		expect(first).toEqual({ hits: [], reading: true, failed: [] });
		await settle();
		const { hits, reading } = await messages.search("wiz", WORKSPACES);
		expect(reading).toBe(false);
		expect(hits.map((hit) => [hit.workspaceId, hit.fromUser])).toEqual([
			["a", true],
			["b", false],
			["both", true],
		]);
		expect(read).toEqual(["here", "away"]);
		now = 120_000;
		await messages.search("wiz", WORKSPACES);
		expect(read).toHaveLength(4);
	});

	test("forgets a Mac that Fleet no longer lists", async () => {
		let sources = [AWAY];
		const messages = new FleetMessages(
			async () => sources,
			async () => listing({ b: "wizard" }),
			() => 0,
		);
		await messages.search("", WORKSPACES);
		await settle();
		expect((await messages.search("wiz", WORKSPACES)).hits).toHaveLength(1);
		sources = [];
		expect((await messages.search("wiz", WORKSPACES)).hits).toEqual([]);
	});

	test("keeps the last messages of a Mac that stops answering, and names it", async () => {
		let now = 0;
		let up = true;
		let reads = 0;
		const messages = new FleetMessages(
			async () => [AWAY],
			async () => {
				reads += 1;
				if (!up) throw new Error("no route");
				return listing({ b: "wizard" });
			},
			() => now,
		);
		await messages.search("", WORKSPACES);
		await settle();
		up = false;
		now = 130_000;
		await messages.search("wiz", WORKSPACES);
		await settle();
		const later = await messages.search("wiz", WORKSPACES);
		expect(later.failed).toEqual(["Away"]);
		expect(later.hits).toHaveLength(1);
		expect(reads).toBe(2);
		now += 30_000;
		await messages.search("wiz", WORKSPACES);
		expect(reads).toBe(3);
	});
});
