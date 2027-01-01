import {
	emptySnapshot,
	reduceMany,
	type SessionSnapshot,
} from "@superset/chat/core";
import type {
	DurableEvent,
	Turn,
	UserContent,
	UserMessage,
} from "@superset/chat/protocol";
import type { HostServiceClient } from "renderer/lib/host-service-client";

export type SessionChat = NonNullable<
	Awaited<
		ReturnType<HostServiceClient["terminalAgents"]["sessionChat"]["query"]>
	>
>;

/** What this window has of a session's file. The numbers are places in it. */
export interface TerminalChat {
	file: string;
	snapshot: SessionSnapshot;
	start: number;
	turn: number;
	end: number;
	hasOlder: boolean;
	/** Lines the next read takes again. */
	loose: number[];
}

function reduced(
	snapshot: SessionSnapshot,
	epoch: string,
	events: readonly DurableEvent[],
): SessionSnapshot {
	const seq = snapshot.cursor?.seq ?? 0;
	return reduceMany(
		snapshot,
		events.map((event, index) => ({
			v: 1,
			sessionId: epoch,
			ts: 0,
			cursor: { epoch, seq: seq + index + 1 },
			event,
		})),
	);
}

/** The chat with one more page in it. The host says when a page starts it over. */
export function withPage(
	chat: TerminalChat | null,
	{ file, harness, page }: SessionChat,
): TerminalChat | null {
	if (!page) return chat;
	const { start, turn, end, hasOlder, loose, isFresh } = page;
	const events = page.events as DurableEvent[];
	if (isFresh || !chat || chat.file !== file) {
		const opened: DurableEvent = {
			type: "session",
			session: { status: "idle", harness },
		};
		const snapshot = reduced(emptySnapshot(), file, [opened, ...events]);
		return { file, snapshot, start, turn, end, hasOlder, loose };
	}
	const snapshot = reduced(chat.snapshot, file, events);
	return end === chat.start
		? { ...chat, snapshot, start, hasOlder, loose }
		: { ...chat, snapshot, turn, end, loose };
}

interface Agent {
	status: "working" | "waiting";
	/** When it said so, by its own Mac's clock, as the file's times are. */
	at: number;
	/** The user stopped it, and its file doesn't say so. */
	isStopped?: boolean;
}

/**
 * Closes a turn whose agent stopped without writing it. A Stop hook can send
 * the agent back to work, and then its file goes on past that Stop.
 */
export function settled(
	snapshot: SessionSnapshot,
	{ status, at, isStopped = false }: Agent,
): SessionSnapshot {
	if (status === "working") return snapshot;
	const open = [...snapshot.turns.values()].filter(
		(turn) => turn.status === "running",
	);
	if (open.length === 0) return snapshot;
	const wroteAt = (turn: Turn) => {
		let last = turn.startedAtMs;
		for (const { item, turnId } of snapshot.items.values()) {
			if (turnId === turn.id) last = Math.max(last, item.startedAtMs);
		}
		return last;
	};
	const turns = new Map(snapshot.turns);
	for (const turn of open) {
		if (wroteAt(turn) > at) continue;
		turns.set(turn.id, {
			...turn,
			status: isStopped ? "interrupted" : "completed",
			completedAtMs: at,
		});
	}
	return { ...snapshot, turns };
}

/** A message sent from the chat, until the agent's file has it. */
export interface SentMessage {
	id: string;
	text: string;
	sentAt: number;
	/** When the user's last message was, by the file's times. An older page adds only earlier ones. */
	after: number;
	/** How many sent before it say the same and aren't in the file yet. */
	before: number;
	/** The agent was started with it, so it's the file's first message. */
	isLaunch?: true;
	/** The file's first message is the launch's, however the agent worded it. */
	followsLaunch?: true;
}

const wordsOf = (content: readonly UserContent[]) =>
	content
		.map((part) => (part.type === "text" ? part.text : ""))
		.join("\n")
		.replace(/\s+/g, " ")
		.trim();

function userMessages(snapshot: SessionSnapshot | undefined): UserMessage[] {
	return [...(snapshot?.items.values() ?? [])].flatMap(({ item }) =>
		item.kind === "user_message" ? [item as UserMessage] : [],
	);
}

export const hasSaid = (snapshot: SessionSnapshot | null): boolean =>
	[...(snapshot?.items.values() ?? [])].some(
		({ item }) => item.kind === "user_message",
	);

/** The user's last messages: the file's, and one it doesn't have yet. */
export function lastSaid(
	snapshot: SessionSnapshot | undefined,
	sent: readonly SentMessage[],
): string[] {
	// An older page's messages stand after the newer ones.
	const written =
		userMessages(snapshot)
			.sort((a, b) => a.startedAtMs - b.startedAtMs)
			.at(-1)?.content ?? [];
	const texts = written.flatMap((part) =>
		part.type === "text" ? [part.text] : [],
	);
	return [texts.join("\n"), sent.at(-1)?.text ?? ""].filter(Boolean);
}

/** The newest of them. Undefined when the file got another one after it was sent. */
export function newestSaid(
	snapshot: SessionSnapshot | undefined,
	sent: readonly SentMessage[],
	/** Those a file has had, as in `Waiting`. */
	had: ReadonlySet<string>,
): string | undefined {
	const waiting = sent
		.filter((message) => !had.has(message.id) && !writtenAs(snapshot, message))
		.sort((a, b) => a.sentAt - b.sentAt)
		.at(-1);
	if (!waiting) return lastSaid(snapshot, [])[0];
	return waiting.after < lastSaidAt(snapshot) ? undefined : waiting.text;
}

function lastSaidAt(snapshot: SessionSnapshot | undefined): number {
	return Math.max(0, ...userMessages(snapshot).map((said) => said.startedAtMs));
}

/** The file's own copy of a message sent from the chat, once it has one. */
export function writtenAs(
	snapshot: SessionSnapshot | undefined,
	{ text, after, before, isLaunch, followsLaunch }: SentMessage,
): UserMessage | undefined {
	const first = userMessages(snapshot).sort(
		(a, b) => a.startedAtMs - b.startedAtMs,
	)[0];
	if (isLaunch) return first;
	const words = wordsOf([{ type: "text", text }]);
	return userMessages(snapshot).filter(
		(said) =>
			said.startedAtMs > after &&
			!(followsLaunch && said.id === first?.id) &&
			wordsOf(said.content) === words,
	)[before];
}

interface Waiting {
	isWorking: boolean;
	now: number;
	/** Those a file has had. After /clear, the file on screen can't say so. */
	had?: ReadonlySet<string>;
}

/** `text`, sent now after the messages in `before`. */
export function sentMessage(
	before: readonly SentMessage[],
	text: string,
	snapshot: SessionSnapshot | undefined,
	agent: Waiting,
): SentMessage {
	const words = wordsOf([{ type: "text", text }]);
	const waiting = stillWaiting(before, snapshot, agent);
	const same = waiting.filter(
		(earlier) =>
			!earlier.isLaunch &&
			wordsOf([{ type: "text", text: earlier.text }]) === words,
	);
	return {
		id: `sent-${agent.now}`,
		text,
		sentAt: agent.now,
		after: lastSaidAt(snapshot),
		before: same.length,
		...(waiting.some(({ isLaunch }) => isLaunch) && { followsLaunch: true }),
	};
}

/** `text`, which the agent was started with, ahead of the messages in `before`. */
export function withLaunch(
	before: readonly SentMessage[],
	text: string,
	now: number,
): SentMessage[] {
	if (before.some(({ isLaunch }) => isLaunch)) return [...before];
	return [
		{
			id: `launch-${now}`,
			text,
			sentAt: now,
			after: 0,
			before: 0,
			isLaunch: true,
		},
		...before.map((message) => ({ ...message, followsLaunch: true as const })),
	];
}

/** Without the newest one that says `text`: it went back in the user's box. */
export function withoutOne(
	sent: readonly SentMessage[],
	text: string,
): SentMessage[] {
	const at = sent.findLastIndex((message) => message.text === text);
	return sent.filter((_, index) => index !== at);
}

/** Without the one sent at `sentAt`. */
export const withoutSent = (sent: readonly SentMessage[], sentAt: number) =>
	withoutAt(
		sent,
		sent.findIndex((message) => message.sentAt === sentAt),
	);

/** Without the one the terminal didn't take. */
export const withoutId = (sent: readonly SentMessage[], id: string) =>
	withoutAt(
		sent,
		sent.findIndex((message) => message.id === id),
	);

/** A later one with its words waits for one less. */
function withoutAt(sent: readonly SentMessage[], at: number): SentMessage[] {
	const gone = sent[at];
	if (!gone) return [...sent];
	if (gone.isLaunch)
		return sent.flatMap(({ followsLaunch, ...message }) =>
			message.isLaunch ? [] : [message],
		);
	const words = wordsOf([{ type: "text", text: gone.text }]);
	return sent.flatMap((message, index) => {
		if (index === at) return [];
		const isSame = wordsOf([{ type: "text", text: message.text }]) === words;
		return index > at && isSame && message.before > 0
			? [{ ...message, before: message.before - 1 }]
			: [message];
	});
}

/** A command such as /config writes nothing, so its message goes after this. */
export const NEVER_WRITTEN_MS = 10_000;

/** A busy Mac's hooks can hold an agent's first message this long before it works on it. */
const LAUNCH_MS = 2 * 60_000;

/** When a message that isn't in the file goes, unless the agent works. */
export const givenUpAt = ({ sentAt, isLaunch }: SentMessage) =>
	sentAt + (isLaunch ? LAUNCH_MS : NEVER_WRITTEN_MS);

export function stillWaiting(
	sent: readonly SentMessage[],
	snapshot: SessionSnapshot | undefined,
	{ isWorking, now, had }: Waiting,
): SentMessage[] {
	return sent.filter(
		(message) =>
			!had?.has(message.id) &&
			!writtenAs(snapshot, message) &&
			(isWorking || now < givenUpAt(message)),
	);
}
