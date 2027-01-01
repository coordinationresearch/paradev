import fs from "node:fs";
import path from "node:path";
import {
	clip,
	isRecord,
	parseTimestamp,
	type SubagentTranscriptEntry,
	summarizeToolInput,
} from "../subagent-transcript";
import { defineSubagentHarness } from "./types";

/** Text of a Claude / Anthropic content block list. */
function blocksText(content: unknown): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return content
		.map((block) =>
			isRecord(block) && typeof block.text === "string" ? block.text : "",
		)
		.filter(Boolean)
		.join("\n");
}

export function parseClaudeSubagentTranscript(
	text: string,
): SubagentTranscriptEntry[] {
	const entries: SubagentTranscriptEntry[] = [];
	let lineNumber = 0;
	for (const line of text.split("\n")) {
		lineNumber += 1;
		if (!line.trim()) continue;
		let record: unknown;
		try {
			record = JSON.parse(line);
		} catch {
			continue;
		}
		if (!isRecord(record)) continue;
		const message = isRecord(record.message) ? record.message : undefined;
		if (!message) continue;
		const type = record.type;
		if (type !== "user" && type !== "assistant") continue;
		const baseId =
			typeof record.uuid === "string" ? record.uuid : `line-${lineNumber}`;
		const timestamp = parseTimestamp(record.timestamp);
		const content = message.content;

		if (typeof content === "string") {
			if (content.trim()) {
				entries.push({
					id: baseId,
					kind: type === "assistant" ? "assistant" : "user",
					text: clip(content),
					timestamp,
				});
			}
			continue;
		}
		if (!Array.isArray(content)) continue;
		content.forEach((block, index) => {
			if (!isRecord(block)) return;
			const id = `${baseId}:${index}`;
			switch (block.type) {
				case "text": {
					const body = typeof block.text === "string" ? block.text.trim() : "";
					if (!body) return;
					entries.push({
						id,
						kind: type === "assistant" ? "assistant" : "user",
						text: clip(body),
						timestamp,
					});
					return;
				}
				case "thinking": {
					const body =
						typeof block.thinking === "string" ? block.thinking.trim() : "";
					if (!body) return;
					entries.push({ id, kind: "thinking", text: clip(body), timestamp });
					return;
				}
				case "tool_use":
					entries.push({
						id,
						kind: "tool_call",
						toolName: typeof block.name === "string" ? block.name : "tool",
						text: summarizeToolInput(block.input),
						timestamp,
					});
					return;
				case "tool_result": {
					const body = blocksText(block.content).trim();
					entries.push({
						id,
						kind: "tool_result",
						text: clip(body),
						timestamp,
					});
					return;
				}
				default:
					return;
			}
		});
	}
	return entries;
}

const LAST_LINES_BYTES = 262_144;

/** What Claude writes last in a child that was stopped partway, alone in its message. */
const INTERRUPTED = new Set([
	"[Request interrupted by user]",
	"[Request interrupted by user for tool use]",
]);

/** The last lines of a transcript, which can be many megabytes. */
function readLastLines(file: string): string[] {
	// O_NONBLOCK: opening a pipe would wait for its writer.
	const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
	try {
		const stat = fs.fstatSync(fd);
		if (!stat.isFile()) return [];
		const buffer = Buffer.alloc(Math.min(stat.size, LAST_LINES_BYTES));
		fs.readSync(fd, buffer, 0, buffer.length, stat.size - buffer.length);
		return buffer.toString("utf8").split("\n");
	} finally {
		fs.closeSync(fd);
	}
}

/** A transcript line that holds a message, or null for Claude's own bookkeeping. */
function messageLine(
	line: string,
): { type?: unknown; timestamp?: unknown; content: unknown } | null {
	try {
		const record: unknown = JSON.parse(line);
		if (!isRecord(record) || !isRecord(record.message)) return null;
		return { ...record, content: record.message.content };
	} catch {
		return null;
	}
}

/**
 * Claude Code. Hooks inside a child run against the parent session file
 * (`<dir>/<sessionId>.jsonl`, same session id as the parent) while the child
 * writes `<dir>/<sessionId>/subagents/agent-<id>.jsonl` with an
 * `agent-<id>.meta.json` sidecar carrying the Task description. SubagentStop
 * names the child directly as `agent_transcript_path`.
 */
export const claudeSubagentHarness = defineSubagentHarness({
	belongsToParentSession: (hint, parentSessionId) =>
		!hint.sessionId || hint.sessionId === parentSessionId,
	resolveTranscriptPath(hint) {
		if (hint.agentTranscriptPath) return hint.agentTranscriptPath;
		const { transcriptPath, sessionId, subagentId } = hint;
		if (!transcriptPath) return undefined;
		if (sessionId && path.basename(transcriptPath) === `${sessionId}.jsonl`) {
			return path.join(
				path.dirname(transcriptPath),
				sessionId,
				"subagents",
				`agent-${subagentId}.jsonl`,
			);
		}
		return transcriptPath;
	},
	parseTranscript: (text) => ({ entries: parseClaudeSubagentTranscript(text) }),
	interruptedAt(transcriptPath) {
		try {
			for (const line of readLastLines(transcriptPath).reverse()) {
				const last = messageLine(line);
				if (!last) continue;
				if (last.type !== "user") return undefined;
				if (!INTERRUPTED.has(blocksText(last.content).trim())) return undefined;
				return Date.parse(String(last.timestamp)) || undefined;
			}
		} catch {
			// No transcript to read.
		}
		return undefined;
	},
	readDescription(transcriptPath) {
		const metaPath = transcriptPath.replace(/\.jsonl$/, ".meta.json");
		try {
			const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
			return isRecord(meta) && typeof meta.description === "string"
				? meta.description
				: undefined;
		} catch {
			return undefined;
		}
	},
});
