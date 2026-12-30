// Fleet: the pure translators, for the worker that reads a terminal agent's own
// session file. The package's index loads native modules a worker can't.
export { ClaudeTranslator } from "./claude/translateStream";
export { mapThreadItem, TERMINAL_OUTPUT_LIMIT } from "./codex/mapThreadItem";
export type { AdapterEvent } from "./types";
