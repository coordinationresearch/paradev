import { statSync } from "node:fs";
import { locateHarnessSessionFile } from "../terminal-agents/harness-sessions/transcript";
import type { HarnessSessionRef } from "../terminal-agents/harness-sessions/types";
import { markAsides } from "./asides/asides";
import { claudeFile } from "./claude-file/claudeFile";
import { codexFile } from "./codex-file/codexFile";
import { type ChatPage, lineAt, readChatPage } from "./readChatPage";
import type { SessionChatRequest } from "./sessionChatRequest";
import {
	MAX_PICTURE_LINE_BYTES,
	type StepPictureBytes,
	type StepPicturePlace,
} from "./stepPicture/stepPicture";
import type { SessionFileFormat } from "./types";

export type { SessionChatRequest } from "./sessionChatRequest";

const FORMATS: Readonly<Record<string, SessionFileFormat>> = {
	claude: claudeFile,
	codex: codexFile,
};

export interface SessionChat {
	/** Names the session's file. It changes when the agent moves to another. */
	file: string;
	harness: string;
	/** Null when nothing was written since. */
	page: ChatPage | null;
}

/** The chat, and where it was read, for a watch on its file. */
export interface SessionChatRead {
	chat: SessionChat;
	path: string;
	size: number;
}

const fileName = (ref: HarnessSessionRef, ino: number) =>
	`${ref.sessionId}:${ino}`;

/** Runs on a worker thread: a session file can be hundreds of megabytes. */
export function readSessionChat(
	ref: HarnessSessionRef,
	request: SessionChatRequest,
): SessionChatRead | null {
	const format = FORMATS[ref.agentId ?? ""];
	const path = format && locateHarnessSessionFile(ref);
	if (!path) return null;
	const { ino, size } = statSync(path);
	const file = fileName(ref, ino);
	const isSameFile = request.kind !== "latest" && request.file === file;
	const cwd = ref.worktreePath ?? "";
	const page = readChatPage({
		path,
		cwd,
		format,
		request: isSameFile ? request : { kind: "latest" },
	});
	return {
		chat: {
			file,
			harness: format.harness,
			page: page && { ...page, events: markAsides(page.events, cwd) },
		},
		path,
		size,
	};
}

/** Null when the agent moved to another file, or the picture is no longer there. */
export function readStepPicture(
	ref: HarnessSessionRef,
	{ file, at, index }: StepPicturePlace,
): StepPictureBytes | null {
	const format = FORMATS[ref.agentId ?? ""];
	const path = format && locateHarnessSessionFile(ref);
	if (!path) return null;
	const line = lineAt(path, {
		at,
		isFile: (ino) => fileName(ref, ino) === file,
		maxBytes: MAX_PICTURE_LINE_BYTES,
	});
	return line === null ? null : (format.picture?.(line, index) ?? null);
}
