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

/** The user's last messages: the file's, and one it doesn't have yet. */
export function lastSaid(
	snapshot: SessionSnapshot | undefined,
	sent: readonly SentMessage[],
): string[] {
	const written = userMessages(snapshot).at(-1)?.content ?? [];
	const texts = written.flatMap((part) =>
		part.type === "text" ? [part.text] : [],
	);
	return [texts.join("\n"), sent.at(-1)?.text ?? ""].filter(Boolean);
}

function lastSaidAt(snapshot: SessionSnapshot | undefined): number {
	return Math.max(0, ...userMessages(snapshot).map((said) => said.startedAtMs));
}

/** How many of the user's messages after `after` say `text`. */
function timesSaid(
	snapshot: SessionSnapshot | undefined,
	text: string,
	after: number,
): number {
	const words = wordsOf([{ type: "text", text }]);
	return userMessages(snapshot).filter(
		({ content, startedAtMs }) =>
			startedAtMs > after && wordsOf(content) === words,
	).length;
}

/** `text`, sent now after the messages in `before`. */
export function sentMessage(
	before: readonly SentMessage[],
	text: string,
	snapshot: SessionSnapshot | undefined,
	agent: { isWorking: boolean; now: number },
): SentMessage {
	const words = wordsOf([{ type: "text", text }]);
	const same = stillWaiting(before, snapshot, agent).filter(
		(earlier) => wordsOf([{ type: "text", text: earlier.text }]) === words,
	);
	return {
		id: `sent-${agent.now}`,
		text,
		sentAt: agent.now,
		after: lastSaidAt(snapshot),
		before: same.length,
	};
}

/** Without the newest one that says `text`: it went back in the user's box. */
export function withoutOne(
	sent: readonly SentMessage[],
	text: string,
): SentMessage[] {
	const at = sent.findLastIndex((message) => message.text === text);
	return sent.filter((_, index) => index !== at);
}

/** Without the one sent at `sentAt`. A later one with its words waits for one less. */
export function withoutSent(
	sent: readonly SentMessage[],
	sentAt: number,
): SentMessage[] {
	const at = sent.findIndex((message) => message.sentAt === sentAt);
	const gone = sent[at];
	if (!gone) return [...sent];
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

export function stillWaiting(
	sent: readonly SentMessage[],
	snapshot: SessionSnapshot | undefined,
	{ isWorking, now }: { isWorking: boolean; now: number },
): SentMessage[] {
	return sent.filter(
		({ text, after, before, sentAt }) =>
			timesSaid(snapshot, text, after) <= before &&
			(isWorking || now - sentAt < NEVER_WRITTEN_MS),
	);
}
