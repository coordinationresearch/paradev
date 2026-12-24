import type { PromptInputCommand } from "../../types";
import type { CommandTokenMatch, TokenStart } from "../matchCommandToken";

const normalize = (text: string) => text.toLowerCase().replace(/\s+/g, " ");
const titleOf = (command: PromptInputCommand) =>
	normalize(command.title).replace(/^\//, "");

const hasAlias = (command: PromptInputCommand, name: string) =>
	command.searchAliases?.some((alias) => normalize(alias) === name) ?? false;

const SPACED = /(^|\s)(\/([^\s/]+\s+\w*))$/;
const TYPED_PAST = /(^|\s)(\/([^\s/]+)\s+)(\S+)(\s?)$/;

/**
 * Fleet: the `typed` commands for a query with a space, such as "sonnet h":
 * those named by the first word, then those the whole query starts.
 */
export function typedCommandsFor(
	commands: PromptInputCommand[],
	query: string,
): PromptInputCommand[] {
	const wanted = normalize(query);
	return commands.filter((command) => {
		if (!command.typed) return false;
		const title = titleOf(command);
		return (
			`${title} ` === wanted ||
			title.startsWith(wanted) ||
			(wanted.endsWith(" ") && hasAlias(command, wanted.slice(0, -1)))
		);
	});
}

/** Fleet: a mid-sentence "/sonnet h", which `matchCommandToken` ends at the space. */
export function matchSpacedCommand(
	text: string,
	start: TokenStart,
	after: string,
): CommandTokenMatch | null {
	if (/^\S/.test(after)) return null;
	const match = SPACED.exec(text);
	if (!match) return null;
	const space = match[1] ?? "";
	if (!space && start === "none") return null;
	return {
		leadOffset: match.index + space.length,
		matchingString: match[3] ?? "",
		replaceableString: match[2] ?? "",
		leading: false,
		sigil: "/",
	};
}

/**
 * Fleet: the command the user typed past without picking it from the menu, and the
 * text it takes with it. "/sonnet fix" is Sonnet, "/sonnet high " is Sonnet
 * high, and "/sonnet hi" waits, since "high" may follow. An alias counts only
 * when one command has it: "/128 fix" is Mac128, "/64 fix" could be two Macs.
 */
export function typedCommand(
	text: string,
	start: TokenStart,
	commands: PromptInputCommand[],
): { command: PromptInputCommand; start: number; end: number } | null {
	const match = TYPED_PAST.exec(text);
	if (!match) return null;
	const [, space = "", token = "", name = "", next = "", ended = ""] = match;
	if (!space && start === "none") return null;
	const typed = commands.filter((command) => command.typed);
	const titled = (title: string) =>
		typed.find((command) => titleOf(command) === normalize(title));
	const from = match.index + space.length;
	const whole = titled(`${name} ${next}`);
	if (whole && ended) return { command: whole, start: from, end: text.length };
	const wanted = normalize(`${name} ${next}`);
	if (!ended && typed.some((command) => titleOf(command).startsWith(wanted)))
		return null;
	const aliased = typed.filter((command) => hasAlias(command, normalize(name)));
	const command =
		titled(name) ?? (aliased.length === 1 ? aliased[0] : undefined);
	return command ? { command, start: from, end: from + token.length } : null;
}
