import type { DurableEvent, Item, ToolCall } from "@superset/chat/protocol";
import { ClaudeTranslator } from "@superset/chat-runtime/translators";
import { fleetNotice, isRelayed, relayedNotice } from "../machineMessage";
import {
	isPictureLineReadable,
	pictureBytes,
	type StepPictureBytes,
	withStepPictures,
} from "../stepPicture/stepPicture";
import { withStepTitle } from "../stepTitle";
import type { SessionFileFormat, SessionFileReader } from "../types";
import { withFileDiffs } from "./fileDiffs";
import { promptText } from "./promptText";

interface Line {
	type?: string;
	subtype?: string;
	uuid?: string;
	timestamp?: string;
	isMeta?: boolean;
	isCompactSummary?: boolean;
	isSidechain?: boolean;
	toolUseResult?: unknown;
	isApiErrorMessage?: boolean;
	promptSource?: string;
	origin?: { kind?: string };
	attachment?: {
		type?: string;
		commandMode?: string;
		prompt?: unknown;
		origin?: { kind?: string };
	};
	message?: { content?: unknown; model?: string };
}

const INTERRUPTED = "[Request interrupted by user";
/** Claude Code writes this after a command it ran itself, with no turn_duration. */
const COMMAND_OUTPUT = /^\s*<local-command-(stdout|stderr)>/;
/** It only opens a list, and Claude can be at work under it. The icon's menu in the chat types it. */
const LIST_COMMAND = "/model";

function parse(raw: string): Line | null {
	try {
		const line: unknown = JSON.parse(raw);
		return typeof line === "object" ? (line as Line | null) : null;
	} catch {
		return null;
	}
}

function toolResults({ message }: Line): number {
	const content = message?.content;
	return Array.isArray(content)
		? content.filter((block) => block?.type === "tool_result").length
		: 0;
}

interface ResultPicture extends StepPictureBytes {
	callId: string;
	index: number;
}

/** The pictures in a line's results, numbered through the whole line. */
function resultPictures({ message }: Line): ResultPicture[] {
	const content = message?.content;
	if (!Array.isArray(content)) return [];
	return content
		.filter((block) => block?.type === "tool_result")
		.flatMap(({ tool_use_id, content: parts }) =>
			(Array.isArray(parts) ? parts : []).flatMap((part) => {
				const source = part?.type === "image" ? part.source : null;
				const picture = pictureBytes(source?.media_type, source?.data);
				return picture ? [{ ...picture, callId: String(tool_use_id) }] : [];
			}),
		)
		.map((picture, index) => ({ ...picture, index }));
}

/** What Claude Code writes as a reply when a resumed session had nothing to answer. */
const NO_REPLY = "No response requested.";

function textOf({ message }: Line): string {
	const content = message?.content;
	if (typeof content === "string") return content.trim();
	if (!Array.isArray(content)) return "";
	return content
		.map((block) =>
			block?.type === "text" && typeof block.text === "string"
				? block.text
				: "",
		)
		.join("\n")
		.trim();
}

const isFromSession = (line: Line) =>
	line.origin?.kind === "peer" ||
	(line.promptSource === undefined && isRelayed(textOf(line)));

/** The words a user line put to the agent, or null when it opens no turn. */
function askedBy(line: Line): string | null {
	if (line.type !== "user" || line.isSidechain) return null;
	if (line.isCompactSummary || toolResults(line) > 0) return null;
	if (line.isMeta && !isFromSession(line)) return null;
	const text = promptText(line.message?.content);
	if (text === LIST_COMMAND) return null;
	return text?.startsWith(INTERRUPTED) ? null : text;
}

/** Thoughts are kept without their text, and a note is about a line the translator doesn't know. */
function isShown(item: Item): boolean {
	const { kind, text, noticeKind } = item as Item & Record<string, unknown>;
	if (kind === "reasoning") return Boolean(text);
	return kind !== "notice" || noticeKind === "compaction";
}

class ClaudeReader implements SessionFileReader {
	private readonly translator: ClaudeTranslator;
	private turn: { id: string; startedAtMs: number } | null = null;
	private isAnswered = false;
	private isListOpen = false;
	/** The open turn's calls with no result yet. */
	private readonly running = new Set<string>();
	private lineId = "";
	private minted = 0;
	private at = 0;
	/** The open turn's last own line. A recap comes long after. */
	private workedAt = 0;

	constructor(cwd: string) {
		this.translator = new ClaudeTranslator({
			cwd,
			now: () => this.now(),
			mintId: () => `${this.lineId}:${this.minted++}`,
		});
	}

	/** Claude Code gives each result inside the turn of its call. */
	loose(): number[] {
		return [];
	}

	read(raw: string, at: number): DurableEvent[] {
		const line = parse(raw);
		if (!line?.uuid || line.isSidechain) return [];
		this.lineId = line.uuid;
		this.minted = 0;
		const time = Date.parse(line.timestamp ?? "");
		if (time > this.at) this.at = time;

		switch (line.type) {
			case "user":
				return this.user(
					line,
					at,
					isPictureLineReadable(raw) ? resultPictures(line) : [],
				);
			case "assistant":
				return [...this.opened(), ...this.assistant(line)];
			case "attachment":
				return this.attachment(line);
			case "system":
				return this.system(line);
			default:
				return [];
		}
	}

	private user(
		line: Line,
		at: number,
		pictures: ResultPicture[],
	): DurableEvent[] {
		const results = toolResults(line);
		if (results > 0) {
			// The record beside several results doesn't say which one it is of.
			const record = results === 1 ? line.toolUseResult : null;
			return this.translated({
				...line,
				tool_use_result: record ?? null,
			}).map((event) =>
				event.type === "item" && event.item.kind === "tool_call"
					? {
							...event,
							item: withStepPictures(
								withStepTitle(withFileDiffs(event.item as ToolCall, record)),
								at,
								pictures.filter(({ callId }) => callId === event.item.id),
							),
						}
					: event,
			);
		}
		const { message } = line;
		if (
			typeof message?.content === "string" &&
			COMMAND_OUTPUT.test(message.content)
		) {
			const isFromList = this.isListOpen;
			this.isListOpen = false;
			return isFromList ? [] : this.ended("completed");
		}
		const typed = promptText(message?.content);
		this.isListOpen = typed === LIST_COMMAND;
		if (typed?.startsWith(INTERRUPTED)) return this.ended("interrupted");
		const text = askedBy(line);
		if (text === null) return [];
		const isRelay = isFromSession(line);
		// Another session's message doesn't stop a step, and ending the turn would lose its result.
		// Only one that starts no page, or a page could begin between a call and its result.
		if (isRelay && line.isMeta && this.running.size > 0) {
			return [this.notice("info", relayedNotice(text))];
		}
		const events = [
			...this.leftOpen(),
			...this.opened(),
			isRelay ? this.notice("info", relayedNotice(text)) : this.asked(text),
		];
		// A command or a shell line can end with no answer.
		this.isAnswered = /^[/!]/.test(text);
		return events;
	}

	/** Claude writes nothing when it's stopped before its first word. */
	private leftOpen(): DurableEvent[] {
		return this.ended(
			this.isAnswered ? "completed" : "interrupted",
			this.workedAt,
		);
	}

	/** Claude records a prompt it took while busy as an attachment. */
	private attachment({ attachment }: Line): DurableEvent[] {
		if (attachment?.type !== "queued_command") return [];
		const text = promptText(attachment.prompt);
		if (!text) return [];
		return [
			...this.opened(),
			attachment.origin?.kind === "peer"
				? this.notice("info", relayedNotice(text))
				: this.asked(text),
		];
	}

	/** Fleet types into a session as the user does, so only the words tell them apart. */
	private asked(text: string): DurableEvent {
		const notice = fleetNotice(text);
		return notice ? this.notice("info", notice) : this.prompt(text);
	}

	/** Claude Code writes its own errors and fillers as if Claude said them. */
	private assistant(line: Line): DurableEvent[] {
		const text = textOf(line);
		if (line.isApiErrorMessage) {
			this.isAnswered = true;
			return [this.notice("error", text || "The API answered with an error")];
		}
		if (line.message?.model === "<synthetic>" && text === NO_REPLY) {
			this.isAnswered = true;
			this.workedAt = this.at;
			return [];
		}
		return this.translated(line);
	}

	private system(line: Line): DurableEvent[] {
		if (line.subtype === "turn_duration") return this.ended("completed");
		return line.subtype === "compact_boundary" ? this.translated(line) : [];
	}

	private prompt(text: string): DurableEvent {
		const startedAtMs = this.now();
		this.workedAt = startedAtMs;
		return this.item({
			id: this.lineId,
			kind: "user_message",
			startedAtMs,
			completedAtMs: startedAtMs,
			content: [{ type: "text", text }],
		});
	}

	private notice(noticeKind: "error" | "info", text: string): DurableEvent {
		const startedAtMs = this.now();
		this.workedAt = startedAtMs;
		return this.item({
			id: this.lineId,
			kind: "notice",
			noticeKind,
			startedAtMs,
			completedAtMs: startedAtMs,
			text,
		});
	}

	private opened(): DurableEvent[] {
		if (this.turn) return [];
		this.turn = { id: `turn:${this.lineId}`, startedAtMs: this.now() };
		this.isAnswered = false;
		return [{ type: "turn", turn: { ...this.turn, status: "running" } }];
	}

	private ended(
		status: "completed" | "interrupted",
		at?: number,
	): DurableEvent[] {
		const { turn } = this;
		if (!turn) return [];
		const stopped = this.itemsOf(this.translator.interrupt(status));
		const completedAtMs = at ?? this.now();
		this.turn = null;
		this.running.clear();
		return [
			...stopped.map((item) => ({
				type: "item" as const,
				item:
					item.kind === "tool_call" ? withStepTitle(item as ToolCall) : item,
				turnId: turn.id,
			})),
			{ type: "turn", turn: { ...turn, status, completedAtMs } },
		];
	}

	private translated(line: object): DurableEvent[] {
		this.isAnswered = true;
		this.workedAt = this.at;
		return this.itemsOf(this.translator.translate(line)).map((item) => {
			if (item.kind === "tool_call") {
				if ((item as ToolCall).status === "running") this.running.add(item.id);
				else this.running.delete(item.id);
			}
			return this.item(item);
		});
	}

	private itemsOf(events: ReturnType<ClaudeTranslator["translate"]>): Item[] {
		return events.flatMap((event) => {
			if (event.kind !== "item") return [];
			return isShown(event.item) ? [event.item] : [];
		});
	}

	private item(item: Item): DurableEvent {
		return {
			type: "item",
			item: item.kind === "tool_call" ? withStepTitle(item as ToolCall) : item,
			turnId: this.turn?.id ?? `between:${this.lineId}`,
		};
	}

	/** The chat sorts by time, and lines written together share one. */
	private now(): number {
		this.at += 0.001;
		return this.at;
	}
}

export const claudeFile = {
	harness: "claude-code",
	startsTurn(raw) {
		if (!raw.includes('"type":"user"') || raw.includes('"tool_result"')) {
			return false;
		}
		const line = parse(raw);
		return line !== null && !line.isMeta && askedBy(line) !== null;
	},
	reader: ({ cwd }) => new ClaudeReader(cwd),
	picture(raw, index) {
		const found = resultPictures(parse(raw) ?? {})[index];
		return found ? { mimeType: found.mimeType, data: found.data } : null;
	},
} satisfies SessionFileFormat;
