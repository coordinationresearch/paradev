const OUTPUT = /^\s*<(local-command-|bash-(stdout|stderr)|system-reminder)/;
/** Claude Code puts tags around a long paste, which is how a long message from the chat goes in. */
const PASTED =
	/\n*<pasted_content id="([^"]*)">\n([\s\S]*?)\n<\/pasted_content id="\1">\n?/g;

const withoutTags = (text: string) =>
	text.replace(PASTED, (tagged, _id, pasted: string, at: number) =>
		[
			at > 0 ? "\n" : "",
			pasted,
			at + tagged.length < text.length ? "\n" : "",
		].join(""),
	);

const field = (text: string, tag: string) =>
	new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(text)?.[1]?.trim();

function words(content: unknown): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	const text = content
		.map((block) =>
			block?.type === "text" && typeof block.text === "string"
				? block.text
				: "",
		)
		.filter(Boolean)
		.join("\n");
	if (text.trim()) return text;
	return content.some((block) => block?.type === "image") ? "[Image]" : "";
}

/** What the user typed, with a command as the user typed it. Null for what Claude Code wrote in the user's place. */
export function promptText(content: unknown): string | null {
	const text = words(content).trim();
	if (!text || OUTPUT.test(text)) return null;
	const typed = text.replace(PASTED, "");
	const command = field(typed, "command-name");
	if (command) {
		const args = field(text, "command-args");
		return [command, args && withoutTags(args)].filter(Boolean).join(" ");
	}
	const shell = field(typed, "bash-input");
	return shell ? `! ${shell}` : withoutTags(text);
}
