import { omitted } from "@superset/shared/session-handoff";
import { sliceEnd, sliceStart } from "./slice-text";
import type { HarnessTurn } from "./types";

const MAX_COMMAND_CHARS = 500;
const MAX_OUTPUT_CHARS = 2_000;
const COMMAND_CUT = ` ${omitted("rest of the command")}`;
const OUTPUT_CUT = `${omitted("start of the output")}\n`;

export function outputText(output: unknown): string {
	if (typeof output === "string") return output;
	if (!Array.isArray(output)) return "";
	return output
		.map((block) => (typeof block?.text === "string" ? block.text : ""))
		.filter(Boolean)
		.join("\n");
}

/** Safe to apply again to its own result. */
export function clipCommand(command: string): string {
	const text = command.trim();
	return text.length <= MAX_COMMAND_CHARS
		? text
		: `${sliceStart(text, MAX_COMMAND_CHARS - COMMAND_CUT.length)}${COMMAND_CUT}`;
}

/** Keeps the end, which is where the outcome is. Safe to apply again. */
export function clipOutput(output: string): string {
	const text = output.trim();
	return text.length <= MAX_OUTPUT_CHARS
		? text
		: `${OUTPUT_CUT}${sliceEnd(text, MAX_OUTPUT_CHARS - OUTPUT_CUT.length)}`;
}

export function toCommandTurn(
	command: string,
	output: string,
	failed: boolean,
): HarnessTurn {
	return {
		kind: "command",
		command: clipCommand(command),
		output: clipOutput(output),
		failed,
	};
}
