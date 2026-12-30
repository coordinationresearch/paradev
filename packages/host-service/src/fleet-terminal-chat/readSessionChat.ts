import { statSync } from "node:fs";
import { locateHarnessSessionFile } from "../terminal-agents/harness-sessions/transcript";
import type { HarnessSessionRef } from "../terminal-agents/harness-sessions/types";
import { markAsides } from "./asides/asides";
import { claudeFile } from "./claude-file/claudeFile";
import { codexFile } from "./codex-file/codexFile";
import { type ChatPage, readChatPage } from "./readChatPage";
import type { SessionChatRequest } from "./sessionChatRequest";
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

/** Runs on a worker thread: a session file can be hundreds of megabytes. */
export function readSessionChat(
	ref: HarnessSessionRef,
	request: SessionChatRequest,
): SessionChat | null {
	const format = FORMATS[ref.agentId ?? ""];
	const path = format && locateHarnessSessionFile(ref);
	if (!path) return null;
	const file = `${ref.sessionId}:${statSync(path).ino}`;
	const isSameFile = request.kind !== "latest" && request.file === file;
	const cwd = ref.worktreePath ?? "";
	const page = readChatPage({
		path,
		cwd,
		format,
		request: isSameFile ? request : { kind: "latest" },
	});
	return {
		file,
		harness: format.harness,
		page: page && { ...page, events: markAsides(page.events, cwd) },
	};
}
