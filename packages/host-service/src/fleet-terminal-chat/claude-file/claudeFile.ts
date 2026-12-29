import type { DurableEvent, Item } from "@superset/chat/protocol";
import { ClaudeTranslator } from "@superset/chat-runtime/translators";
import type { SessionFileFormat, SessionFileReader } from "../types";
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
	attachment?: { type?: string; commandMode?: string; prompt?: unknown };
	message?: { content?: unknown };
}

const INTERRUPTED = "[Request interrupted by user";
/** Claude Code writes this after a command it ran itself, with no turn_duration. */
const COMMAND_OUTPUT = /^\s*<local-command-(stdout|stderr)>/;

function parse(raw: string): Line | null {
	try {
		const line: unknown = JSON.parse(raw);
		return typeof line === "object" ? (line as Line | null) : null;
	} catch {
		return null;
	}
}

function hasToolResult({ message }: Line): boolean {
	const content = message?.content;
	return (
		Array.isArray(content) &&
		content.some((block) => block?.type === "tool_result")
	);
}

/** The words a user line put to the agent, or null when it opens no turn. */
function askedBy(line: Line): string | null {
	if (line.type !== "user" || line.isSidechain) return null;
	if (line.isMeta || line.isCompactSummary || hasToolResult(line)) return null;
	const text = promptText(line.message?.content);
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

	read(raw: string): DurableEvent[] {
		const line = parse(raw);
		if (!line?.uuid || line.isSidechain) return [];
		this.lineId = line.uuid;
		this.minted = 0;
		const time = Date.parse(line.timestamp ?? "");
		if (time > this.at) this.at = time;

		switch (line.type) {
			case "user":
				return this.user(line);
			case "assistant":
				return [...this.opened(), ...this.translated(line)];
			case "attachment":
				return this.attachment(line);
			case "system":
				return this.system(line);
			default:
				return [];
		}
	}

	private user(line: Line): DurableEvent[] {
		if (hasToolResult(line)) {
			return this.translated({
				...line,
				tool_use_result: line.toolUseResult ?? null,
			});
		}
		const { message } = line;
		if (
			typeof message?.content === "string" &&
			COMMAND_OUTPUT.test(message.content)
		) {
			return this.ended("completed");
		}
		if (promptText(message?.content)?.startsWith(INTERRUPTED)) {
			return this.ended("interrupted");
		}
		const text = askedBy(line);
		if (text === null) return [];
		const events = [...this.leftOpen(), ...this.opened(), this.prompt(text)];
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
		return text ? [...this.opened(), this.prompt(text)] : [];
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
		return [
			...stopped.map((item) => ({
				type: "item" as const,
				item,
				turnId: turn.id,
			})),
			{ type: "turn", turn: { ...turn, status, completedAtMs } },
		];
	}

	private translated(line: object): DurableEvent[] {
		this.isAnswered = true;
		this.workedAt = this.at;
		return this.itemsOf(this.translator.translate(line)).map((item) =>
			this.item(item),
		);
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
			item,
			turnId: this.turn?.id ?? `between:${this.lineId}`,
		};
	}

	/** The chat sorts by time, and lines written together share one. */
	private now(): number {
		this.at += 0.001;
		return this.at;
	}
}

export const claudeFile: SessionFileFormat = {
	harness: "claude-code",
	startsTurn(raw) {
		if (!raw.includes('"type":"user"') || raw.includes('"tool_result"')) {
			return false;
		}
		const line = parse(raw);
		return line !== null && askedBy(line) !== null;
	},
	reader: ({ cwd }) => new ClaudeReader(cwd),
};
