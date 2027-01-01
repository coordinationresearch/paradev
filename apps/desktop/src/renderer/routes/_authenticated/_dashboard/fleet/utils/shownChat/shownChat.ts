import { formatAttachmentTag, type SessionSnapshot } from "@superset/chat/core";
import type { UserContent, UserMessage } from "@superset/chat/protocol";
import {
	LEGACY_WORKSPACE_ATTACHMENTS_DIR,
	WORKSPACE_ATTACHMENTS_DIR,
} from "@superset/shared/workspace-attachments";

const IMAGE_TYPES = new Map(
	Object.entries({
		png: "image/png",
		jpg: "image/jpeg",
		jpeg: "image/jpeg",
		gif: "image/gif",
		webp: "image/webp",
	}),
);

const DIRS = [WORKSPACE_ATTACHMENTS_DIR, LEGACY_WORKSPACE_ATTACHMENTS_DIR]
	.map((dir) => dir.replaceAll(".", "\\."))
	.join("|");
const LAST_PATH = new RegExp(`(?:^|\\s)((?:${DIRS})/[A-Za-z0-9._-]+)\\s*$`);

export const imageType = (name: string) =>
	IMAGE_TYPES.get(name.split(".").pop()?.toLowerCase() ?? "") ?? "";

type FileLine = { name: string; attachmentId: string; mimeType: string };

/** The lists of files that can end a message: each one's heading, and how a line names a file. */
const FILE_LISTS: {
	heading: string;
	read: (line: string) => FileLine | undefined;
}[] = [
	{
		heading:
			"# Attached files\n\nThe user attached these files. They are available on this host at:\n\n",
		read: (line) => {
			const [, name, attachmentId] =
				/^- (.+): \/.*\/attachments\/([\w-]+)\/[^/]+$/.exec(line) ?? [];
			if (!name || !attachmentId) return;
			return { name, attachmentId, mimeType: imageType(name) };
		},
	},
	{
		heading: "Attached files:\n",
		read: (line) => {
			const [, path, name] =
				/^`(\/[^`]*\/fleet-attach\/[0-9a-f]{12}\/([^`/]+))`$/.exec(line) ?? [];
			return path && name
				? { name, attachmentId: path, mimeType: "" }
				: undefined;
		},
	},
];

/** The files a first message or the phone lists after the user's words, as files. */
export function withAttachedFiles(text: string): UserContent[] {
	for (const { heading, read } of FILE_LISTS) {
		const at = text.lastIndexOf(heading);
		if (at < 0 || (at > 0 && !text.slice(0, at).endsWith("\n\n"))) continue;
		const lines = text
			.slice(at + heading.length)
			.trimEnd()
			.split("\n");
		const files = lines.map(read);
		if (!files.every((file) => file !== undefined)) continue;
		return [
			{ type: "text", text: text.slice(0, at).trimEnd() },
			...files.map((file) => ({ type: "attachment" as const, ...file })),
		];
	}
	return [{ type: "text", text }];
}

/** The paths the message box puts after the user's words, as the tags a chat draws files from. */
export function withAttachmentTags(text: string): string {
	const tags: string[] = [];
	let words = text;
	for (;;) {
		const last = LAST_PATH.exec(words);
		if (!last?.[1]) break;
		const path = last[1];
		tags.unshift(formatAttachmentTag({ path, type: imageType(path) }));
		words = words.slice(0, last.index);
	}
	return tags.length > 0 ? [words, ...tags].join("\n").trim() : text;
}

/**
 * What Fleet types after an answer the user sent with one press (chap/act.py's TAKES,
 * chap/suggested.py's PICKED). Its score of the user's answers reads this in the
 * session, and the user never wrote it.
 */
const PRESS_NOTE =
	/(?<=\S) \((?:Your recommendation|Suggested answer), (?:sent via|said on|picked) [^()\n]{1,40}\)\s*$|(?<=^Go with your recommendation\.) \((?:Sent|Said) [^()\n]{1,40}\)\s*$/;

/** How the first message ends in a session that one of Fleet's jobs started, as "(Started by Fleet's roadmaps.)". */
const STARTED_NOTE = /\s+\(Started by (Fleet's [^()\n]{1,40})\.\)\s*$/;

/**
 * The user's words, with the files they name as files and without Fleet's note on them. `isOnePress` and `startedBy` are that
 * note, for the label over the bubble.
 */
export function shownContent(text: string): UserContent[] {
	const isOnePress = PRESS_NOTE.test(text);
	const startedBy = STARTED_NOTE.exec(text)?.[1];
	const words = text.replace(PRESS_NOTE, "").replace(STARTED_NOTE, "");
	return withAttachedFiles(words).map((part) =>
		part.type === "text"
			? {
					...part,
					text: withAttachmentTags(part.text),
					...(isOnePress && { isOnePress }),
					...(startedBy && { startedBy }),
				}
			: part,
	);
}

type Entry =
	SessionSnapshot["items"] extends ReadonlyMap<string, infer E> ? E : never;
const shownEntries = new WeakMap<Entry, Entry>();

/**
 * The chat with the user's files drawn as files, and the user's words without Fleet's note. A message in `names` (item id to the
 * id it was sent with) keeps the row it had on its way.
 */
export function shownChat(
	snapshot: SessionSnapshot,
	names: ReadonlyMap<string, string>,
): SessionSnapshot {
	const items = new Map(snapshot.items);
	for (const [id, entry] of snapshot.items) {
		if (entry.item.kind !== "user_message") continue;
		const message = entry.item as UserMessage;
		const clientId = names.get(id) ?? message.clientId;
		const known = shownEntries.get(entry);
		if (known && (known.item as UserMessage).clientId === clientId) {
			items.set(id, known);
			continue;
		}
		const isChanged = message.content.some(
			(part) =>
				part.type === "text" &&
				(PRESS_NOTE.test(part.text) ||
					STARTED_NOTE.test(part.text) ||
					LAST_PATH.test(part.text) ||
					withAttachedFiles(part.text).length > 1),
		);
		if (!isChanged && clientId === message.clientId) continue;
		const shown: Entry = {
			...entry,
			item: {
				...message,
				...(clientId && { clientId }),
				content: message.content.flatMap((part) =>
					part.type === "text"
						? shownContent(part.text).map((shown) =>
								shown.type === "text" ? { ...part, ...shown } : shown,
							)
						: [part],
				),
			} as UserMessage,
		};
		shownEntries.set(entry, shown);
		items.set(id, shown);
	}
	return { ...snapshot, items };
}
