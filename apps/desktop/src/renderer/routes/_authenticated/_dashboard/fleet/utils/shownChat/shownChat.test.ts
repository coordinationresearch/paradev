import { expect, test } from "bun:test";
import { emptySnapshot, transcriptItemKey } from "@superset/chat/core";
import type { UserMessage } from "@superset/chat/protocol";
import {
	shownChat,
	shownContent,
	withAttachedFiles,
	withAttachmentTags,
} from "./shownChat";

test("the paths after the user's words become tags, in their order", () => {
	expect(
		withAttachmentTags(
			"Make these match .paradev/attachments/a_1.png .superset/attachments/notes.txt",
		),
	).toBe(
		[
			"Make these match",
			'<attachment path=".paradev/attachments/a_1.png" type="image/png" />',
			'<attachment path=".superset/attachments/notes.txt" />',
		].join("\n"),
	);
});

test("a path in the middle of a sentence stays in it", () => {
	const text = "Why is .paradev/attachments/a.png so big?";
	expect(withAttachmentTags(text)).toBe(text);
});

test("the files a workspace starts with come off the user's words", () => {
	const block = [
		"# Attached files",
		"The user attached these files. They are available on this host at:",
		"- Shot at 8.58: AM.png: /Users/me/.paradev/host/o1/attachments/a-1/a-1.png\n- notes.txt: /Users/me/.paradev/host/o1/attachments/b-2/b-2.txt",
	].join("\n\n");
	expect(withAttachedFiles(`Match these\n\n${block}`)).toEqual([
		{ type: "text", text: "Match these" },
		{
			type: "attachment",
			attachmentId: "a-1",
			name: "Shot at 8.58: AM.png",
			mimeType: "image/png",
		},
		{
			type: "attachment",
			attachmentId: "b-2",
			name: "notes.txt",
			mimeType: "",
		},
	]);
	const quoted = `${block}\n\nWhat is this list for?`;
	expect(withAttachedFiles(quoted)).toEqual([{ type: "text", text: quoted }]);
});

test("a file sent from the phone shows by its name", () => {
	const path = "/Users/me/.local/state/fleet-attach/ab12ab12ab12/photo.jpg";
	expect(withAttachedFiles(`Use this\n\nAttached files:\n\`${path}\``)).toEqual(
		[
			{ type: "text", text: "Use this" },
			{
				type: "attachment",
				attachmentId: path,
				name: "photo.jpg",
				mimeType: "",
			},
		],
	);
});

test("Fleet's note comes off an answer sent with one press", () => {
	const words = (text: string) => shownContent(text);
	const plain = (text: string) => [{ type: "text" as const, text }];
	const pressed = (text: string) => [
		{ type: "text" as const, text, isOnePress: true },
	];
	for (const [text, shown] of [
		[
			"Go with your recommendation. (Sent from Fleet's launcher.)",
			"Go with your recommendation.",
		],
		[
			"Go with your recommendation. (Said on a Fleet call.)",
			"Go with your recommendation.",
		],
		[
			"Yes to both: drop it, then stop. (Your recommendation, sent via ParaFleet Driver.)",
			"Yes to both: drop it, then stop.",
		],
		["B (Your recommendation, said on a Fleet call.)", "B"],
		[
			"Yes, ship it (Your recommendation, sent via ParaFleet Driver, pressed by the user.)",
			"Yes, ship it",
		],
		[
			"Only the red one (Suggested answer, sent via Fleet Mobile.)",
			"Only the red one",
		],
		[
			"Only the red one (for now) (Suggested answer, picked in ParaDev.)",
			"Only the red one (for now)",
		],
		["Keep it (Sent from Fleet Mobile.)", undefined],
		["Yes (Your recommendation, sent via Fleet.) but later", undefined],
		["Go with your recommendation. (Not Q2.)", undefined],
	] as const)
		expect(words(text)).toEqual(shown ? pressed(shown) : plain(text));

	const item: UserMessage = {
		id: "line-9",
		kind: "user_message",
		startedAtMs: 9,
		content: [
			{ type: "text", text: "Yes (Suggested answer, picked on Fleet Mobile.)" },
		],
	};
	const snapshot = {
		...emptySnapshot(),
		items: new Map([["line-9", { item, turnId: "t" }]]),
	} as ReturnType<typeof emptySnapshot>;
	const [entry] = shownChat(snapshot, new Map()).items.values();
	expect((entry?.item as UserMessage).content).toEqual(pressed("Yes"));
});

test("the note of the Fleet job that started a session comes off its first message", () => {
	const text = "/roadmap Command palette → Search and every command";
	const note = "(Started by Fleet's roadmaps.)";
	const shown = [
		{ type: "text" as const, text, startedBy: "Fleet's roadmaps" },
	];
	expect(shownContent(`${text}\n\n${note}`)).toEqual(shown);
	for (const own of [
		`${note} is on every one`,
		`${text} (Started by me.)`,
		note,
	])
		expect(shownContent(own)).toEqual([{ type: "text", text: own }]);

	const item: UserMessage = {
		id: "line-1",
		kind: "user_message",
		startedAtMs: 1,
		content: [{ type: "text", text: `${text}\n\n${note}` }],
	};
	const snapshot = {
		...emptySnapshot(),
		items: new Map([["line-1", { item, turnId: "t" }]]),
	} as ReturnType<typeof emptySnapshot>;
	const [entry] = shownChat(snapshot, new Map()).items.values();
	expect((entry?.item as UserMessage).content).toEqual(shown);
});

test("a message keeps the key it was sent with", () => {
	const item: UserMessage = {
		id: "line-9",
		kind: "user_message",
		startedAtMs: 9,
		content: [{ type: "text", text: "Go on" }],
	};
	const snapshot = {
		...emptySnapshot(),
		items: new Map([["line-9", { item, turnId: "t" }]]),
	} as ReturnType<typeof emptySnapshot>;
	const shown = shownChat(snapshot, new Map([["line-9", "sent-1"]]));
	const message = shown.items.get("line-9")?.item;
	expect(message && transcriptItemKey(message)).toBe("sent-1");
	expect(shownChat(snapshot, new Map()).items.get("line-9")?.item).toBe(item);
});
