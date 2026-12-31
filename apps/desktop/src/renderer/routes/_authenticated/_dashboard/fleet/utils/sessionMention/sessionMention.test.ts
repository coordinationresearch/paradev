import { expect, test } from "bun:test";
import {
	mentionNames,
	sessionMentionText,
	splitSessionMentions,
} from "./sessionMention";

const WEB = "https://app.example.com";
const row = (id: string, name: string, more = {}) => ({
	id,
	name,
	projectId: "p1",
	hostId: "h1",
	type: "worktree",
	createdAt: new Date(0),
	...more,
});

test("lists open sessions, the last written to first, without marks, stages and times", () => {
	const names = mentionNames(
		[
			row("old", "🎨 Old look"),
			row("new", "🧪 New one", { createdAt: new Date(9) }),
			row("wrote", "🚨 ✋ 🔭 Market ⏳ 3h", { hostId: "h2" }),
			row("here", "🏷️ This one"),
			row("gone", "🧹 Archived", { archivedAt: 1 }),
			row("checkout", "main", { type: "local" }),
			row("used", "main", { type: "local" }),
		],
		new Map([["p1", { name: "Core" }]]),
		{ wrote: 9, used: 5, here: 10 },
		"here",
		WEB,
	);
	expect(names.map(({ name }) => name)).toEqual([
		"🔭 Market",
		"main",
		"🧪 New one",
		"🎨 Old look",
	]);
	expect(names[0]).toMatchObject({
		kind: "session",
		hint: "Core",
		href: `${WEB}/workspaces/wrote?host=h2`,
	});
});

test("a mention reads back from its text", () => {
	const mention = {
		name: "🔭 Market [2]",
		href: `${WEB}/workspaces/w-1?host=h2`,
	};
	expect(
		splitSessionMentions(`Ask ${sessionMentionText(mention)}, then stop`),
	).toEqual(["Ask ", mention, ", then stop"]);
	expect(splitSessionMentions(`See [docs](${WEB}/docs)`)).toEqual([
		`See [docs](${WEB}/docs)`,
	]);
});
