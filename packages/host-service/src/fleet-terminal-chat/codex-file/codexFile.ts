import type {
	DurableEvent,
	Item,
	ToolCall,
	ToolContent,
} from "@superset/chat/protocol";
import { isUsageLimitMessage } from "@superset/chat/protocol";
import { mapThreadItem } from "@superset/chat-runtime/translators";
import { MAX_FIELD_CHARS, terminalOutput } from "../clipEvent";
import { fleetNotice, withoutAnswerNote } from "../machineMessage";
import { withStepTitle } from "../stepTitle";
import type { SessionFileFormat, SessionFileReader } from "../types";

type Fields = Record<string, unknown>;
type ThreadItem = Parameters<typeof mapThreadItem>[0];

interface Call {
	turnId: string;
	/** Places of the lines that tell about it: its turn's start and end, its own, its output's. */
	lines: number[];
	startedAtMs: number;
	/** Unset while its script can still start commands. */
	endedAtMs?: number;
	/** What the chat shows for it. Null for a call that only waits on another. */
	item: ToolCall | null;
	/** A finished item took this call's place in the chat. */
	replaced: boolean;
	/** Its command still ran when the call gave its output. */
	isLive?: boolean;
}

/** Long enough for the timestamp and the payload's type, which start every line. */
const HEAD_CHARS = 300;
const PAYLOAD_TYPE = /"payload":\{"type":"(\w+)"/;
const TIMESTAMP = /"timestamp":"([^"]+)"/;

const WAITING_TOOLS = new Set(["write_stdin", "wait", "wait_agent"]);
const SHELL_TOOLS = new Set([
	"shell",
	"shell_command",
	"local_shell",
	"exec_command",
]);

const LITERAL =
	/`(?:[^`\\]|\\[\s\S])*`|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g;
const SCRIPT_HEADER = /^Script [^\n]*\n(?:Wall time[^\n]*\n)?(?:Output:\n?)?/;
const LIVE_SCRIPT = /^Script running with cell ID/;
const LIVE_SESSION = /session[_ ]id"?\W{0,3}\d/i;
/** Codex's own helpers print a live command's session as a last line of `123` or `{"sid":123}`. */
const LIVE_SESSION_LINE = /(?:^|\n)(?:\{"\w+":)?\d+\}?\s*$/;

function fields(value: unknown): Fields {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Fields)
		: {};
}

function records(value: unknown): Fields[] {
	return Array.isArray(value) ? value.map(fields) : [];
}

function text(value: unknown): string {
	return typeof value === "string" ? value : "";
}

function number(value: unknown): number | undefined {
	return typeof value === "number" && Number.isFinite(value)
		? value
		: undefined;
}

function json(raw: string): Fields {
	try {
		return fields(JSON.parse(raw));
	} catch {
		return {};
	}
}

function joined(blocks: unknown): string {
	return records(blocks)
		.map((block) => text(block.text))
		.filter(Boolean)
		.join("\n");
}

/** The script of `["/bin/zsh", "-lc", "<script>"]`, or the arguments joined. */
function commandText(command: unknown): string {
	if (!Array.isArray(command)) return text(command);
	return /^-l?c$/.test(String(command[1]))
		? String(command.at(-1))
		: command.join(" ");
}

/** Cut before it is parsed, so the old and the new text end at the same line. */
function clippedDiff(diff: string): string {
	if (diff.length <= MAX_FIELD_CHARS) return diff;
	return diff.slice(0, diff.lastIndexOf("\n", MAX_FIELD_CHARS) + 1);
}

const STATUS: Record<string, string> = {
	in_progress: "inProgress",
	declined: "declined",
	failed: "failed",
};

const ACTION: Record<string, string> = { list_files: "listFiles" };

function fileChange(path: string, change: Fields) {
	return {
		path,
		kind: {
			type: text(change.type),
			move_path: text(change.move_path) || null,
		},
		diff: clippedDiff(text(change.unified_diff) || text(change.content)),
	};
}

function mcpResult(result: Fields) {
	const content = records(result.content).map((block) =>
		"data" in block
			? { type: "text", text: `[${text(block.type) || "file"}]` }
			: block,
	);
	if (content.length > 0) return { content };
	const { structuredContent } = result;
	return structuredContent == null ? null : { structuredContent };
}

/** A rollout's item in the app-server's spelling. Null for one the chat leaves out. */
function threadItem(item: Fields, id: string): ThreadItem | null {
	const status = STATUS[text(item.status)] ?? "completed";
	switch (item.type) {
		case "AgentMessage": {
			const words = joined(item.content);
			return words.trim() ? { type: "agentMessage", id, text: words } : null;
		}
		case "Reasoning": {
			// The chat draws `text`, which mapThreadItem fills from `content`.
			const content = [item.raw_content, item.summary_text]
				.map((part) => (Array.isArray(part) ? part.filter(text) : []))
				.find((part) => part.length > 0);
			return content ? { type: "reasoning", id, summary: [], content } : null;
		}
		case "Plan":
			return { type: "plan", id, text: text(item.text) };
		case "CommandExecution": {
			const { secs, nanos } = fields(item.duration);
			return {
				type: "commandExecution",
				id,
				command: commandText(item.command),
				cwd: text(item.cwd),
				status,
				commandActions: records(item.parsed_cmd).map(
					({ type, cmd, ...action }) => ({
						...action,
						type: ACTION[text(type)] ?? text(type),
						command: text(cmd),
					}),
				),
				aggregatedOutput: text(item.aggregated_output),
				exitCode: number(item.exit_code),
				durationMs: (number(secs) ?? 0) * 1e3 + (number(nanos) ?? 0) / 1e6,
			};
		}
		case "FileChange":
			return {
				type: "fileChange",
				id,
				status,
				changes: Object.entries(fields(item.changes)).map(([path, change]) =>
					fileChange(path, fields(change)),
				),
			};
		case "McpToolCall": {
			const message = text(fields(item.error).message);
			return {
				type: "mcpToolCall",
				id,
				server: text(item.server),
				tool: text(item.tool),
				status,
				arguments: item.arguments,
				result: mcpResult(fields(item.result)),
				error: message ? { message } : null,
			};
		}
		case "WebSearch":
			return { type: "webSearch", id, query: text(item.query) };
		case "ImageView":
			return { type: "imageView", id, path: text(item.path) };
		case "Extension":
			if (item.kind === "web.search") {
				return { type: "webSearch", id, query: text(item.query) };
			}
			if (item.kind === "clock.sleep") {
				return { type: "sleep", id, durationMs: number(item.durationMs) ?? 0 };
			}
			return { type: "dynamicToolCall", id, tool: text(item.kind), status };
		case "CollabAgentToolCall":
			return { type: "dynamicToolCall", id, tool: text(item.tool), status };
		case "SubAgentActivity":
			return {
				type: "subAgentActivity",
				id,
				kind: text(item.kind),
				agentPath: text(item.agent_path),
			};
		case "ContextCompaction":
			return { type: "contextCompaction", id };
		default:
			return null;
	}
}

function patchedFiles(patch: string) {
	const [, ...parts] = patch.split(/^\*\*\* (Add|Update|Delete) File: (.+)$/m);
	const changes: ReturnType<typeof fileChange>[] = [];
	for (let index = 0; index + 2 < parts.length; index += 3) {
		const [verb = "", path = "", section = ""] = parts.slice(index);
		const body = section.replace(/^\*\*\* .*\n?/gm, "").replace(/^\n/, "");
		changes.push(
			fileChange(path, {
				type: verb.toLowerCase(),
				move_path: /^\*\*\* Move to: (.+)$/m.exec(section)?.[1],
				content: verb === "Add" ? body.replace(/^\+/gm, "") : body,
			}),
		);
	}
	return changes;
}

const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r" };

function literalText(literal: string): string {
	return literal
		.slice(1, -1)
		.replace(/\\([\s\S])/g, (_, char: string) => ESCAPES[char] ?? char);
}

const started = { status: "inProgress" };

function patchItem(id: string, patch: string): ThreadItem {
	const changes = patchedFiles(patch);
	return changes.length > 0
		? { ...started, type: "fileChange", id, changes }
		: { ...started, type: "dynamicToolCall", id, tool: "apply_patch" };
}

/**
 * What a script is about to do, read from its text: the id it gives a command
 * is in the file only once the command ends. Null for a script that only waits.
 */
function scriptItem(id: string, source: string): ThreadItem | null {
	const script = source
		.replace(/^\s*\/\/.*$/gm, "")
		.replace(/\bload\([^()]*\)/g, "");
	const tools = [...script.matchAll(/\btools\.(\w+)/g)].map(([, name]) => name);
	const tool = tools.find((name) => name && !WAITING_TOOLS.has(name));
	if (tools.length > 0 && !tool) return null;
	const literals = (script.match(LITERAL) ?? []).map(literalText);

	if (tool === "apply_patch") {
		const patch = literals.find((literal) => literal.includes("*** Begin"));
		return patchItem(id, patch ?? "");
	}
	const mcp = /^mcp__(.+?)__(.+)$/.exec(tool ?? "");
	if (mcp) {
		const [, server, name] = mcp;
		return { ...started, type: "mcpToolCall", id, server, tool: name };
	}
	if (tool && !SHELL_TOOLS.has(tool)) {
		return { ...started, type: "dynamicToolCall", id, tool };
	}
	const named = script.search(/\bcmd\s*:/);
	const command =
		named >= 0
			? (script.slice(named).match(LITERAL) ?? []).map(literalText)[0]
			: literals.find((literal) => /[\s/]/.test(literal.trim()));
	return command?.trim()
		? { ...started, type: "commandExecution", id, command }
		: null;
}

function callItem(id: string, call: Fields): ThreadItem | null {
	const name = text(call.name);
	if (call.type === "custom_tool_call") {
		const input = text(call.input);
		return name === "apply_patch"
			? patchItem(id, input)
			: scriptItem(id, input);
	}
	if (WAITING_TOOLS.has(name)) return null;
	const input = json(text(call.arguments));
	if (SHELL_TOOLS.has(name)) {
		const command = commandText(input.cmd ?? input.command);
		return { ...started, type: "commandExecution", id, command };
	}
	return {
		...started,
		type: "dynamicToolCall",
		id,
		tool: name,
		namespace: text(call.namespace) || null,
		arguments: input,
	};
}

function callOutput(output: unknown) {
	const raw = typeof output === "string" ? output : joined(output);
	const shell = json(raw);
	const words = text(shell.output) || raw.replace(SCRIPT_HEADER, "");
	const exitCode =
		number(fields(shell.metadata).exit_code) ??
		number(Number(/^Process exited with code (\d+)$/m.exec(raw)?.[1]));
	return {
		words,
		exitCode,
		failed: raw.startsWith("Script failed") || Boolean(exitCode),
		liveScript: LIVE_SCRIPT.test(raw),
		liveSession:
			LIVE_SESSION.test(raw) ||
			(SCRIPT_HEADER.test(raw) && LIVE_SESSION_LINE.test(words)),
	};
}

function withOutput(
	content: ToolContent[],
	words: string,
	exitCode: number | undefined,
): ToolContent[] {
	const [first] = content;
	if (first?.type === "terminal") {
		return [
			{
				...first,
				...terminalOutput(words),
				...(exitCode === undefined ? {} : { exitCode }),
			},
		];
	}
	if (first || !words.trim()) return content;
	return [{ type: "text", text: words }];
}

class CodexReader implements SessionFileReader {
	private turn: { id: string; startedAtMs: number } | null = null;
	/** A review runs in a turn of its own, inside one whose start isn't recorded. */
	private outerTurnId = "";
	/** Of the last turn, oldest first, and earlier ones whose command outlived its turn. */
	private readonly calls = new Map<string, Call>();
	private at = 0;
	private firstAtMs = 0;
	private lineAt = 0;
	private turnAt = 0;
	/** Places of finished items whose call is on an older page. */
	private readonly late: number[] = [];

	constructor(private readonly cwd: string) {}

	loose(): number[] {
		const open = [...this.calls.values()].filter(
			({ item, replaced, isLive }) =>
				item && !replaced && (isLive || item.status === "running"),
		);
		return [...new Set([...open.flatMap(({ lines }) => lines), ...this.late])];
	}

	read(line: string, at: number): DurableEvent[] {
		return this.events(line, at).map((event) =>
			event.type === "item" && event.item.kind === "tool_call"
				? { ...event, item: withStepTitle(event.item as ToolCall) }
				: event,
		);
	}

	private events(line: string, at: number): DurableEvent[] {
		this.lineAt = at;
		const head = line.slice(0, HEAD_CHARS);
		const type = PAYLOAD_TYPE.exec(head)?.[1];
		const before = this.at;
		const time = Date.parse(TIMESTAMP.exec(head)?.[1] ?? "");
		if (time > this.at) this.at = time;
		this.firstAtMs ||= this.at;

		switch (type) {
			case "task_started":
				return this.taskStarted(json(line), before);
			case "task_complete":
			case "turn_aborted":
				return this.taskEnded(fields(json(line).payload));
			case "item_completed":
				return this.itemCompleted(fields(json(line).payload));
			case "function_call":
			case "custom_tool_call":
				return this.callStarted(fields(json(line).payload));
			case "function_call_output":
			case "custom_tool_call_output":
				return this.callEnded(fields(json(line).payload));
			default:
				return [];
		}
	}

	private taskStarted(line: Fields, endedAtMs: number): DurableEvent[] {
		const { turn_id, root_turn_id } = fields(line.payload);
		const id = text(turn_id);
		if (!id) return [];
		const last = this.turn;
		const events = this.stopCalls(last ? "canceled" : "completed", endedAtMs);
		for (const [callId, call] of this.calls) {
			if (!call.isLive || call.replaced) this.calls.delete(callId);
		}
		this.outerTurnId = text(root_turn_id);
		this.turnAt = this.lineAt;
		if (last) {
			events.push({
				type: "turn",
				turn: { ...last, status: "interrupted", completedAtMs: endedAtMs },
			});
		}
		this.turn = { id, startedAtMs: this.at };
		events.push({ type: "turn", turn: { ...this.turn, status: "running" } });
		return events;
	}

	private taskEnded(payload: Fields): DurableEvent[] {
		const id = this.turn?.id || text(payload.turn_id);
		if (!id) return [];
		const message = text(fields(payload.error).message);
		const status =
			payload.type === "turn_aborted"
				? "interrupted"
				: payload.error
					? "failed"
					: "completed";
		const startedAtMs =
			this.turn?.startedAtMs ??
			(number(payload.started_at) ?? this.at / 1e3) * 1e3;
		const events = this.stopCalls(
			status === "completed" ? "completed" : "canceled",
			this.at,
		);
		for (const call of this.calls.values()) {
			if (call.turnId === id) call.lines.push(this.lineAt);
		}
		this.turn = null;
		events.push({
			type: "turn",
			turn: {
				id,
				status,
				startedAtMs,
				completedAtMs: this.at,
				...(status === "failed"
					? {
							error: {
								message,
								...(isUsageLimitMessage(message)
									? { kind: "usage_limit" as const }
									: {}),
							},
						}
					: {}),
			},
		});
		return events;
	}

	private itemCompleted(payload: Fields): DurableEvent[] {
		const item = fields(payload.item);
		const turnId = this.turnOf(text(payload.turn_id));
		const ownId = text(item.id);
		if (!turnId || !ownId) return [];
		const completedAtMs = number(payload.completed_at_ms) ?? this.at;
		const startedAtMs = number(payload.started_at_ms) ?? completedAtMs;
		// Codex once counted `item-1`, `item-2` anew each time it was resumed.
		const id = /^item-\d+$/.test(ownId) ? `${turnId}:${ownId}` : ownId;

		if (item.type === "UserMessage") {
			const words = withoutAnswerNote(joined(item.content)) || "[Image]";
			const notice = fleetNotice(words);
			if (notice) {
				return [
					{
						type: "item",
						turnId,
						item: {
							id,
							kind: "notice",
							noticeKind: "info",
							startedAtMs,
							completedAtMs,
							text: notice,
						},
					},
				];
			}
			return [
				{
					type: "item",
					turnId,
					item: {
						id,
						kind: "user_message",
						startedAtMs,
						completedAtMs,
						content: [{ type: "text", text: words }],
					},
				},
			];
		}

		const source = threadItem(item, id);
		if (!source) return [];
		const mapped = this.mapped(source, startedAtMs, completedAtMs);
		if (!mapped) return [];
		if (mapped.kind !== "tool_call" && item.type !== "SubAgentActivity") {
			return [{ type: "item", turnId, item: mapped }];
		}
		if (startedAtMs < this.firstAtMs) {
			this.late.push(this.lineAt);
			return [];
		}
		const callId = this.takeCall(ownId, turnId, startedAtMs);
		return [
			{ type: "item", turnId, item: { ...mapped, id: callId ?? mapped.id } },
		];
	}

	private turnOf(id: string): string | undefined {
		return this.turn && (!id || id === this.outerTurnId) ? this.turn.id : id;
	}

	private callStarted(payload: Fields): DurableEvent[] {
		const id = text(payload.call_id);
		const turnId =
			this.turn?.id ||
			text(fields(payload.internal_chat_message_metadata_passthrough).turn_id);
		if (!id || !turnId) return [];
		const source = callItem(id, payload);
		const mapped = source && this.mapped(source, this.at);
		const item = mapped?.kind === "tool_call" ? (mapped as ToolCall) : null;
		if (item) item.status = "running";
		this.calls.set(id, {
			turnId,
			lines: [this.turnAt, this.lineAt],
			startedAtMs: this.at,
			item,
			replaced: false,
		});
		return item ? [{ type: "item", turnId, item }] : [];
	}

	private callEnded(payload: Fields): DurableEvent[] {
		const call = this.calls.get(text(payload.call_id));
		if (!call) return [];
		call.lines.push(this.lineAt);
		const output = callOutput(payload.output);
		if (!output.liveScript) call.endedAtMs = this.at;
		if (!call.item || call.replaced) return [];
		const live = output.liveScript || output.liveSession;
		call.isLive = live;
		call.item = {
			...call.item,
			content: withOutput(call.item.content, output.words, output.exitCode),
			...(live
				? {}
				: {
						status: output.failed ? "failed" : "completed",
						completedAtMs: this.at,
					}),
		};
		return [{ type: "item", turnId: call.turnId, item: call.item }];
	}

	/**
	 * The id of the call that made this item. Only older items carry it: a
	 * script's items are its own by when they started, and the first takes the
	 * place of the running row.
	 */
	private takeCall(
		itemId: string,
		turnId: string,
		startedAtMs: number,
	): string | null {
		const named = this.calls.has(itemId) ? itemId : null;
		const callId =
			named ??
			[...this.calls]
				.reverse()
				.find(
					([, call]) =>
						call.turnId === turnId &&
						call.startedAtMs <= startedAtMs &&
						startedAtMs <= (call.endedAtMs ?? Number.POSITIVE_INFINITY),
				)?.[0];
		const call = callId ? this.calls.get(callId) : undefined;
		if (!callId || !call?.item || call.replaced) return null;
		call.replaced = true;
		return callId;
	}

	private stopCalls(
		status: "completed" | "canceled",
		completedAtMs: number,
	): DurableEvent[] {
		const events: DurableEvent[] = [];
		for (const call of this.calls.values()) {
			if (call.replaced || call.item?.status !== "running") continue;
			if (call.isLive && status === "completed") continue;
			call.item = { ...call.item, status, completedAtMs };
			events.push({ type: "item", turnId: call.turnId, item: call.item });
		}
		return events;
	}

	private mapped(
		source: ThreadItem,
		startedAtMs: number,
		completedAtMs?: number,
	): Item | null {
		const item = mapThreadItem(source, {
			cwd: this.cwd,
			startedAtMs,
			completedAtMs,
		});
		if (item?.kind !== "tool_call") return item;
		const call = item as ToolCall;
		// It repeats a patch's diffs and an MCP result's text.
		if (call.toolName !== "commandExecution") delete call.rawOutput;
		call.content = call.content.map((part) =>
			part.type === "terminal"
				? { ...part, ...terminalOutput(part.output) }
				: part,
		);
		return call;
	}
}

export const codexFile: SessionFileFormat = {
	harness: "codex",
	startsTurn: (line) =>
		PAYLOAD_TYPE.exec(line.slice(0, HEAD_CHARS))?.[1] === "task_started",
	reader: ({ cwd }) => new CodexReader(cwd),
};
