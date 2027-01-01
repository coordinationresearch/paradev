import { describe, expect, test } from "bun:test";
import type { MessageHit } from "main/lib/fleet-messages/find-messages";
import { bucketWorkspaces, rankSwitcherRows } from "../bucketWorkspaces";
import { addMessageHits } from "./addMessageHits";

const workspace = (id: string, name: string, day: number) => ({
	id,
	name,
	branch: id,
	projectName: "paradev",
	hostName: "Mac",
	agentStatus: "idle" as const,
	lastAgentEventAt: null,
	createdAt: new Date(2026, 10, day),
	pr: null,
});

const hit = (
	workspaceId: string,
	fromUser: boolean,
	...found: string[]
): [string, MessageHit] => [
	workspaceId,
	{ workspaceId, fromUser, found, before: "", match: found[0] ?? "", after: "" },
];

describe("addMessageHits", () => {
	const groups = bucketWorkspaces(
		[
			workspace("a", "Wizard steps", 1),
			workspace("b", "Account form", 2),
			workspace("c", "Onboarding", 3),
		],
		null,
	);
	const find = (query: string, ...hits: [string, MessageHit][]) =>
		addMessageHits(
			rankSwitcherRows(groups, query),
			groups,
			query,
			new Map(hits),
		).map((row) => [row.workspace.id, row.said?.fromUser]);

	test("names first, then the user's words, then the agent's", () => {
		expect(
			find(
				"wiz",
				hit("c", false, "wiz"),
				hit("b", true, "wiz"),
				hit("a", true, "wiz"),
			),
		).toEqual([
			["a", undefined],
			["b", true],
			["c", false],
		]);
	});

	test("a former name comes before anything said", () => {
		const [id, was] = hit("c", false, "wiz");
		expect(
			find("wiz", hit("b", true, "wiz"), [id, { ...was, isFormerName: true }]),
		).toEqual([
			["a", undefined],
			["c", false],
			["b", true],
		]);
	});

	test("a former name comes before a branch that has the words, and shows on its own row", () => {
		const branches = bucketWorkspaces(
			[
				{ ...workspace("d", "Gradient", 4), branch: "keep-bubble-tails" },
				{ ...workspace("e", "Chat", 3), branch: "bubble-tails" },
				workspace("f", "Bubble tails", 1),
				workspace("g", "Phone chat", 5),
			],
			null,
		);
		const was = (id: string): [string, MessageHit] => [
			id,
			{
				...hit(id, false, "bubble", "tails")[1],
				match: "Bubble tails",
				isFormerName: true,
			},
		];
		expect(
			addMessageHits(
				rankSwitcherRows(branches, "bubble tails"),
				branches,
				"bubble tails",
				new Map([was("e"), was("g")]),
			).map((row) => [row.workspace.id, row.said?.isFormerName]),
		).toEqual([
			["f", undefined],
			["g", true],
			["e", true],
			["d", undefined],
		]);
	});

	test("every word has to be in the name or the messages", () => {
		expect(
			find("account wiz", hit("b", true, "wiz"), hit("c", true, "wiz")),
		).toEqual([["b", true]]);
	});

	test("an answer to fewer letters adds nothing", () => {
		expect(find("wizx", hit("b", true, "wiz"))).toEqual([]);
		const stale = hit("c", true, "wizard", "steps");
		expect(find("steps", stale)).toEqual([["a", undefined]]);
	});
});
