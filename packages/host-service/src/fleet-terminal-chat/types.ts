import type { DurableEvent } from "@superset/chat/protocol";
import type { StepPictureBytes } from "./stepPicture";

/**
 * Turns the lines of one agent's session file into chat events, oldest first.
 * Every id comes from the file, so a second read of a line gives the same item
 * and an earlier start changes nothing after it.
 */
export interface SessionFileReader {
	/** `at` is the line's place in the file. */
	read(line: string, at: number): DurableEvent[];
	/**
	 * Places of lines whose other half wasn't read: a call still open, or a
	 * result whose call is on an older page. The next read takes them first.
	 */
	loose(): number[];
}

export interface SessionFileFormat {
	/**
	 * The picture a step's `step_picture` names, from the line it names. Codex
	 * has none: its file doesn't say which of its steps a picture belongs to.
	 */
	picture?(line: string, index: number): StepPictureBytes | null;
	/** The harness name the chat view knows this agent by. */
	harness: string;
	/** Whether a page can begin at this line without cutting a turn. */
	startsTurn(line: string): boolean;
	reader(options: { cwd: string }): SessionFileReader;
}
