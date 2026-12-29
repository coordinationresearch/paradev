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
