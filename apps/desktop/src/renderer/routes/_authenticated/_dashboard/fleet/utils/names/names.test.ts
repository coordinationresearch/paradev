import { describe, expect, test } from "bun:test";
import { type FleetName, matchNames, nameAt } from "./names";

const NAMES: FleetName[] = [
	{ kind: "project", id: "p1", name: "Core" },
	{ kind: "project", id: "p2", name: "Prompt Library" },
	{ kind: "project", id: "p3", name: "Shop Floor" },
	...["A", "B", "C", "D"].map(
		(name): FleetName => ({ kind: "project", id: name, name: `Extra ${name}` }),
	),
	{ kind: "mac", id: "m1", name: "Notebook", alias: "Mac128" },
	{ kind: "mac", id: "m2", name: "Studio32" },
	{ kind: "model", id: "Opus", name: "Opus", hint: "Claude" },
	{ kind: "person", id: "h1", name: "José Prado" },
	{ kind: "person", id: "h2", name: "Core" },
];

const SESSIONS: FleetName[] = [
	{ kind: "session", id: "s1", name: "🔭 Market", hint: "Shop Floor" },
	{ kind: "session", id: "s2", name: "🌊 Core tabs", hint: "Core" },
];

test("sessions lead, except over a name typed in full, and are found by project", () => {
	const kinds = (query: string) =>
		matchNames([...SESSIONS, ...NAMES], query).map(({ kind, names }) => [
			kind,
			names[0]?.name,
		]);
	expect(kinds("")[0]).toEqual(["session", "🔭 Market"]);
	expect(kinds("mark")).toEqual([["session", "🔭 Market"]]);
	expect(kinds("cor")[0]).toEqual(["session", "🌊 Core tabs"]);
	expect(kinds("core")[0]).toEqual(["project", "Core"]);
	expect(kinds("shop")).toEqual([
		["project", "Shop Floor"],
		["session", "🔭 Market"],
	]);
});

const listed = (query: string) =>
	matchNames(NAMES, query).map(({ kind, names }) => [
		kind,
		...names.map(({ name }) => name),
	]);

describe("matchNames", () => {
	test("a bare @ lists projects, Macs, models and people, with a few projects", () => {
		expect(listed("")).toEqual([
			["project", "Core", "Prompt Library", "Shop Floor", "Extra A", "Extra B"],
			["mac", "Notebook", "Studio32"],
			["model", "Opus"],
			["person", "José Prado", "Core"],
		]);
	});

	test("the group with the best match comes first", () => {
		expect(listed("op")).toEqual([
			["model", "Opus"],
			["project", "Shop Floor"],
		]);
	});

	test("finds a later word, another name, and a name without its accents", () => {
		expect(listed("lib")).toEqual([["project", "Prompt Library"]]);
		expect(listed("mac1")).toEqual([["mac", "Notebook"]]);
		expect(listed("jose")).toEqual([["person", "José Prado"]]);
		expect(listed("nobody")).toEqual([]);
	});
});

test("nameAt takes the longest whole name", () => {
	const names: FleetName[] = [
		{ kind: "person", id: "1", name: "Ana" },
		{ kind: "person", id: "2", name: "Ana Ruiz" },
	];
	expect(nameAt(names, "ask @Ana Ruiz.", 4)?.name).toBe("Ana Ruiz");
	expect(nameAt(names, "ask @Ana now", 4)?.name).toBe("Ana");
	expect(nameAt(names, "ask @Anab", 4)).toBeNull();
});
