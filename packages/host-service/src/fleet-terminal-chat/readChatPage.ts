import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import type { DurableEvent } from "@superset/chat/protocol";
import { clipEvent } from "./clipEvent";
import type { SessionFileFormat } from "./types";

const PAGE_BYTES = 2 * 1024 * 1024;
/** Past it a page begins mid-turn, so one giant turn can't hold the worker. */
const MAX_PAGE_BYTES = 128 * 1024 * 1024;
export const MAX_LOOSE = 200;
/** How much of the open turn a poll reads again, to match results to their calls. */
const REPLAY_BYTES = 16 * 1024 * 1024;

export type ChatPageRequest =
	| { kind: "latest" }
	/** What came after `end`, read again from the turn that was open there. */
	| {
			kind: "newer";
			start: number;
			turn: number;
			end: number;
			loose: number[];
	  }
	| { kind: "older"; before: number; loose: number[] };

/** Every number is a place in the file, in bytes, where a line begins. */
export interface ChatPage {
	events: DurableEvent[];
	start: number;
	/** The last turn's first line. */
	turn: number;
	end: number;
	hasOlder: boolean;
	/** Lines the next request sends back, since their other half may be there. */
	loose: number[];
	/** It starts the chat over: nothing the reader already has comes before it. */
	isFresh: boolean;
}

interface Line {
	at: number;
	text: string;
}

/** The whole lines of `[from, to)`. One still being written waits for the next read. */
function linesOf(fd: number, from: number, to: number): Line[] {
	const bytes = Buffer.allocUnsafe(Math.max(0, to - from));
	const read = readSync(fd, bytes, 0, bytes.length, from);
	const lines: Line[] = [];
	let at = 0;
	for (;;) {
		const end = bytes.subarray(0, read).indexOf(0x0a, at);
		if (end < 0) return lines;
		lines.push({ at: from + at, text: bytes.toString("utf8", at, end) });
		at = end + 1;
	}
}

/** The lines before `to`, from a turn's start at least a page back. */
function pageBefore(
	fd: number,
	to: number,
	format: SessionFileFormat,
	pageBytes: number,
	maxPageBytes: number,
): { lines: Line[]; start: number } {
	for (let bytes = pageBytes; ; bytes *= 4) {
		const from = Math.max(0, to - bytes);
		const read = linesOf(fd, from, to);
		if (from === 0) return { lines: read, start: 0 };
		// The first one may have begun before `from`.
		const lines = read.slice(1);
		const first = lines.findIndex(({ text }) => format.startsTurn(text));
		const found = lines[first];
		if (found) return { lines: lines.slice(first), start: found.at };
		if (bytes >= maxPageBytes && lines[0]) {
			return { lines, start: lines[0].at };
		}
	}
}

function linesAt(fd: number, places: number[], size: number): Line[] {
	return [...new Set(places)]
		.sort((a, b) => a - b)
		.flatMap((at) => firstLine(fd, at, size));
}

/** The open turn's lines: all of them, or its first and those from `replayBytes` before `end`. */
function openTurn(
	fd: number,
	{ turn, end }: { turn: number; end: number },
	size: number,
	replayBytes: number,
): Line[] {
	const from = end - replayBytes;
	if (from <= turn) return linesOf(fd, turn, size);
	return [...firstLine(fd, turn, size), ...linesOf(fd, from, size).slice(1)];
}

function turnOf(event: DurableEvent): string | null {
	if (event.type === "item") return event.turnId;
	return event.type === "turn" ? event.turn.id : null;
}

/**
 * One page of the chat in an agent's session file, or null when nothing came
 * after `end`. Pages begin where a turn does, so each is read on its own.
 */
export function readChatPage({
	path,
	cwd,
	format,
	request,
	pageBytes = PAGE_BYTES,
	maxPageBytes = MAX_PAGE_BYTES,
	replayBytes = REPLAY_BYTES,
}: {
	path: string;
	cwd: string;
	format: SessionFileFormat;
	request: ChatPageRequest;
	pageBytes?: number;
	maxPageBytes?: number;
	replayBytes?: number;
}): ChatPage | null {
	const fd = openSync(path, "r");
	try {
		const { size } = fstatSync(fd);
		const reader = format.reader({ cwd });
		const before = (to: number) =>
			pageBefore(fd, to, format, pageBytes, maxPageBytes);
		if (request.kind === "older") {
			const end = request.before;
			const { lines, start } = before(end);
			const events = lines.flatMap(({ text, at }) => reader.read(text, at));
			// The next page's first line is what ends this one's last turn.
			const seen = new Set(events.map(turnOf));
			const ending = linesAt(fd, [end, ...request.loose], size).flatMap(
				({ text, at }) => reader.read(text, at),
			);
			events.push(...ending.filter((event) => seen.has(turnOf(event))));
			return {
				events: events.map(clipEvent),
				start,
				turn: start,
				end,
				hasOlder: start > 0,
				loose: reader.loose().slice(-MAX_LOOSE),
				isFresh: false,
			};
		}

		// Too much at once is read as a chat just opened, from its end.
		const isNewer =
			request.kind === "newer" &&
			request.end <= size &&
			size - request.end <= replayBytes;
		if (isNewer && request.end === size) return null;
		const { lines, start } = isNewer
			? {
					lines: openTurn(fd, request, size, replayBytes),
					start: request.turn,
				}
			: before(size);
		if (isNewer) {
			const read = new Set(lines.map(({ at }) => at));
			const places = [request.start, ...request.loose];
			const missing = places.filter((at) => !read.has(at));
			lines.push(...linesAt(fd, missing, size));
			lines.sort((a, b) => a.at - b.at);
		}
		const last = lines.at(-1);
		const end = last ? last.at + Buffer.byteLength(last.text) + 1 : start;
		if (isNewer && end <= request.end) return null;
		const from = isNewer ? request.end : start;
		let turn = start;
		const events: DurableEvent[] = [];
		for (const { at, text } of lines) {
			if (format.startsTurn(text)) turn = at;
			const read = reader.read(text, at);
			if (at >= from) events.push(...read);
		}
		return {
			events: events.map(clipEvent),
			start,
			turn,
			end,
			hasOlder: start > 0,
			loose: reader.loose().slice(-MAX_LOOSE),
			isFresh: !isNewer,
		};
	} finally {
		closeSync(fd);
	}
}

interface LinePlace {
	at: number;
	isFile: (ino: number) => boolean;
	maxBytes: number;
}

/**
 * The line that begins at this place, of the file `isFile` knows by its inode. Null when
 * the file is gone or is another one now, and when the line is over `maxBytes`.
 */
export function lineAt(
	path: string,
	{ at, isFile, maxBytes }: LinePlace,
): string | null {
	let fd: number;
	try {
		fd = openSync(path, "r");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
		throw error;
	}
	try {
		const { ino, size } = fstatSync(fd);
		if (!isFile(ino) || at >= size) return null;
		return firstLine(fd, at, size, maxBytes)[0]?.text ?? null;
	} finally {
		closeSync(fd);
	}
}

function firstLine(
	fd: number,
	from: number,
	size: number,
	maxBytes = Number.POSITIVE_INFINITY,
): Line[] {
	const end = Math.min(size, from + maxBytes);
	for (let bytes = 64 * 1024; ; bytes *= 8) {
		const to = Math.min(end, from + bytes);
		const lines = linesOf(fd, from, to);
		if (lines.length > 0 || to === end) return lines.slice(0, 1);
	}
}
