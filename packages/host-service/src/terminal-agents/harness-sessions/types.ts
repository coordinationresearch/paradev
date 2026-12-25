export type HarnessEnv = Record<string, string | undefined> | undefined;

/** Everything known about where one harness session might live. */
export interface HarnessSessionRef {
	agentId: string | null | undefined;
	sessionId: string | null | undefined;
	worktreePath?: string | null;
	/** The file the harness's own hook said it writes this session to. */
	reportedPath?: string | null;
	/** The launch env, so a pinned provider account is read from its own dir. */
	env?: HarnessEnv;
}

/** A ref whose agent and session id are present and safe to put in a path. */
export interface HarnessSessionQuery {
	sessionId: string;
	worktreePath: string | null;
	env: HarnessEnv;
}

export type HarnessTurn =
	| {
			/** `notice` is text the harness put in the user's place. */
			kind: "user" | "assistant" | "summary" | "notice";
			text: string;
	  }
	| { kind: "command"; command: string; output: string; failed: boolean }
	| { kind: "edit"; path: string };

/**
 * What one chunk of a session file holds. A call and its result can sit in
 * different chunks, so they stay apart until `resolveOutcomes` has them all.
 */
export type HarnessRecord =
	| HarnessTurn
	| { kind: "call"; id: string; command?: string; path?: string }
	| { kind: "result"; id: string; output: string; failed: boolean };

/**
 * A harness that keeps one file per session: where to find it and how to read
 * the conversation out of it. The lookup order, the trust rule for a reported
 * path, and the bounded read are shared and never name a harness. Everything
 * here runs on a worker thread, so it must stay free of native imports.
 *
 * Register one in `HARNESS_SESSION_FILES`.
 */
export interface HarnessSessionFiles {
	/** The session's file, found from the harness's layout under `env`. */
	locate(query: HarnessSessionQuery): string | null;
	/** A chunk's records, oldest first. The chunk may start mid-line. */
	parse?(raw: string): HarnessRecord[];
}

/**
 * Whether a harness still keeps a session, for resume and fork. Reading a
 * session back is `HarnessSessionFiles`' job, and runs on a worker; this
 * answers on the event loop and may use native stores (OpenCode's SQLite).
 *
 * Register one in `HARNESS_SESSION_STORES`.
 */
export interface HarnessSessionStore {
	/**
	 * `null` means it cannot tell, which callers must not read as absence:
	 * `false` refuses a fork.
	 */
	hasSession(query: HarnessSessionQuery): boolean | null;
}
