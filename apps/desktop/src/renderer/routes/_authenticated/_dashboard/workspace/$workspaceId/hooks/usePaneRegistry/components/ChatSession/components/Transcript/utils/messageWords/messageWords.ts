import type { parseAttachmentTags } from "../../../../utils/attachmentTags";

type Said = Pick<
	ReturnType<typeof parseAttachmentTags>,
	"quotes" | "text" | "pastedTexts"
>;

function asMarkdownQuote(text: string): string {
	return text
		.split("\n")
		.map((line) => (line ? `> ${line}` : ">"))
		.join("\n");
}

/** All the text of the user's message, with what it quotes and what the user pasted in it. */
export function messageWords({ quotes, text, pastedTexts }: Said): string {
	return [...quotes.map(asMarkdownQuote), text, ...pastedTexts]
		.filter(Boolean)
		.join("\n\n");
}
