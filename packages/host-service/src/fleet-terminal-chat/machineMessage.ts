/**
 * Messages in a session's file that the user didn't write. The phone's Session screen
 * has the same rules.
 */

/** How a message another Claude session sent begins. */
const RELAYED = "Another Claude session sent a message";
const SENDER = /<[\w-]+-message\b[^<>]*? (?:from-name|teammate_id)="([^"<>]*)"/;
/** How a message ends that Fleet, or another of the user's agents, sent into a session. */
const SENT_BY =
	/\(Sent by (?:~\/Desktop\/Agents\/([\w./-]+?)|the (\w+) watcher|([\w-]+-recovery))\.\)\s*$/;
/** How Fleet's own begin that don't end that way, and what a notice says before the rest. */
const FROM_FLEET: [RegExp, string][] = [
	[
		/^[\s\S]{0,8}?Auto-advanced by Fleet, not the user:\s*/,
		"Auto-advanced by Fleet: ",
	],
	[
		/^(?=\S+ restarted at about [^\n]{1,40} and ended this session\.)/,
		"Message from Fleet: ",
	],
	[
		/^(?=`away` moved this conversation from |[^\n]{1,120}`away` moved this session (?:back from \S+ )?to )/,
		"Message from away: ",
	],
];
/** What Fleet adds to an answer that waits in Codex's queue: the question it's for. */
const ANSWERS =
	/\n\n\(This answers "[^\n"]*"(?:, where you recommended "[^\n"]*")?\. If the user has written since, or the work has moved on, ignore this\.\)\s*$/;

const oneLine = (text: string) => text.split(/\s+/).filter(Boolean).join(" ");

export const isRelayed = (text: string) => text.trimStart().startsWith(RELAYED);

/** What to say of a message another session sent. */
export function relayedNotice(text: string): string {
	const name = oneLine(SENDER.exec(text)?.[1] ?? "");
	return `Message from another session${name && `: ${name}`}`;
}

/** The user's message without the note that names the question it answers. */
export const withoutAnswerNote = (text: string) => text.replace(ANSWERS, "");

/** What to say of a message Fleet or one of the user's agents sent, or null when it's the user's. */
export function fleetNotice(message: string): string | null {
	const text = message.trim();
	const sent = SENT_BY.exec(text);
	if (sent) {
		const [, folder, watcher, recovery] = sent;
		const name = watcher ? `the ${watcher}` : (folder ?? recovery);
		const from = name === "session-watch" ? "Fleet" : name;
		return `Message from ${from}: ${oneLine(text.slice(0, sent.index))}`;
	}
	for (const [opens, says] of FROM_FLEET) {
		const match = opens.exec(text);
		if (match) return says + oneLine(text.slice(match[0].length));
	}
	return null;
}
