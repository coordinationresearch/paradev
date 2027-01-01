import { describe, expect, test } from "bun:test";
import type { MessageHit } from "main/lib/fleet-messages/find-messages";
import { bucketWorkspaces } from "renderer/commandPalette/ui/WorkspaceList/utils/bucketWorkspaces";
import { justIn, searchSections } from "./searchSections";

const AT = new Date("2026-12-31T16:27:00Z").getTime();
const NO_HITS = new Map<string, MessageHit>();

/** `minutes` since its agent last did something. */
const session = (
	id: string,
	name: string,
	project: string,
	minutes: number,
	branch = `${id}-branch`,
) => ({
	id,
	name,
	branch,
	projectId: project,
	projectName: project,
	hostName: "Mac",
	agentStatus: "idle" as const,
	lastAgentEventAt: AT - minutes * 60_000,
	createdAt: new Date(AT - 86_400_000),
	pr: null,
});

const SESSIONS = [
	session("pages", "🎨 Landing pages", "Website", 1),
	session("old", "🛬 Landing ⏳ 19h", "Memo", 1140),
	session("new", "🛬 Landing", "Memo", 200),
	session("icons", "⛺ App icons", "Website", 25),
	session("setup", "🔥 Setup", "Fleet", 35, "landing-page"),
];
const ids = (rows: { workspace: { id: string } }[]) =>
	rows.map((row) => row.workspace.id);
const said = (workspaceId: string, isFormerName = false): MessageHit => ({
	workspaceId,
	before: "the ",
	match: "landing",
	after: " page",
	fromUser: true,
	found: ["landing"],
	...(isFormerName && { isFormerName }),
});

const search = (
	text: string,
	{
		project = "Memo" as string | null,
		viewed = [] as string[],
		hits = NO_HITS as ReadonlyMap<string, MessageHit>,
		current = null as string | null,
	} = {},
) =>
	searchSections(
		bucketWorkspaces(SESSIONS, current),
		text,
		hits,
		viewed,
		project,
	);

describe("searchSections", () => {
	test("the user's project leads another one's newer session", () => {
		const found = search("landing");
		expect(ids(found.here)).toEqual(["new", "old"]);
		expect(ids(found.elsewhere)).toEqual(["pages"]);
	});

	test("the session the user was last in leads its section", () => {
		expect(ids(search("landing", { viewed: ["old"] }).here)).toEqual([
			"old",
			"new",
		]);
	});

	test("an exact name leads one that only starts so, whatever the user was in", () => {
		const found = search("landing", { project: null, viewed: ["pages"] });
		expect(found.here).toEqual([]);
		expect(ids(found.elsewhere)).toEqual(["new", "old", "pages"]);
	});

	test("the open session comes after the others with its name", () => {
		const found = search("landing", { current: "new", viewed: ["new", "old"] });
		expect(ids(found.here)).toEqual(["old", "new"]);
	});

	test("finds a name by its emoji", () => {
		expect(ids(search("🔥").elsewhere)).toEqual(["setup"]);
	});

	test("only emoji are ignored in an exact name", () => {
		const found = searchSections(
			bucketWorkspaces(
				[
					session("dot", ".env", "Fleet", 1),
					session("env", "🌱 env", "Fleet", 9),
				],
				null,
			),
			"env",
			NO_HITS,
			["dot"],
			"Fleet",
		);
		expect(ids(found.here)).toEqual(["env", "dot"]);
	});

	test("no words lists every session", () => {
		expect(search("", { project: null }).elsewhere).toHaveLength(5);
	});

	test("a match by branch, and one only in messages, each stay apart", () => {
		const found = search("landing", {
			hits: new Map([["icons", said("icons")]]),
		});
		expect(ids(found.byDetail)).toEqual(["setup"]);
		expect(ids(found.said)).toEqual(["icons"]);
	});

	test("a former name counts as a name, after today's", () => {
		const hits = new Map([["icons", said("icons", true)]]);
		const found = search("landing", { project: "Website", hits });
		expect(ids(found.here)).toEqual(["pages", "icons"]);
	});

	test("lists every match, and says how many of a flood it left out", () => {
		const many = Array.from({ length: 160 }, (_, n) =>
			session(`s${n}`, `📱 iPhone Duo ${n}`, "Memo", n),
		);
		const found = searchSections(
			bucketWorkspaces(many, null),
			"duo",
			NO_HITS,
			[],
			"Memo",
		);
		expect(found.here).toHaveLength(150);
		expect(found.hidden).toBe(10);
	});
});

describe("justIn", () => {
	test("lists where the user was, newest first, without what is on screen", () => {
		const rows = justIn(
			bucketWorkspaces(SESSIONS, "new"),
			["new", "icons", "gone", "pages", "old"],
			new Set(["pages"]),
		);
		expect(ids(rows)).toEqual(["icons", "old"]);
	});
});
