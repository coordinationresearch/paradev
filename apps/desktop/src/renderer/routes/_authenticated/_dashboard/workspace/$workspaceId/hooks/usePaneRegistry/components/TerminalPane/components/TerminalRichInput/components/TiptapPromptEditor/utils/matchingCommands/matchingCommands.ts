import {
	getCommandMatchRank,
	type SlashCommand,
	shouldSuppressSlashMenuForCommittedCommand,
	sortSlashCommandMatches,
} from "../../slash-commands";

/** Fleet: "/re" means resume, though many skills start with it too. */
function isShortForResume(name: string, query: string): boolean {
	return name === "resume" && query.length >= 2 && name.startsWith(query);
}

export function matchingCommands(
	commands: SlashCommand[],
	query: string,
): SlashCommand[] {
	const q = query.toLowerCase();
	if (shouldSuppressSlashMenuForCommittedCommand(q, commands)) return [];
	const matches = commands.flatMap((command) => {
		const rank = getCommandMatchRank(command, q);
		return rank === null ? [] : [{ command, rank }];
	});
	const sorted = sortSlashCommandMatches(matches);
	const whole = sorted.filter(({ name }) => name.toLowerCase() === q);
	const resume = sorted.filter(({ name }) => isShortForResume(name, q));
	const starting = sorted.filter(({ name }) =>
		name.toLowerCase().startsWith(q),
	);
	return [...new Set([...whole, ...resume, ...starting, ...sorted])];
}
