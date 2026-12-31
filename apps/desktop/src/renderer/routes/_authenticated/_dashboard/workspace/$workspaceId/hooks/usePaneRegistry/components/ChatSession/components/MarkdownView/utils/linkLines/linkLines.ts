import { loneWebLink } from "../../../../utils/webLinks";
import {
	type MarkdownNode,
	parseMarkdown,
} from "../../../Transcript/utils/transcriptFind/utils/markdownText";

export type BlockPart =
	| { kind: "text"; text: string }
	| { kind: "link"; text: string; url: string };

const INDENTED_CODE = /^(?: {4,}|\t)/;
const HEADING_RULE = /^\s*(?:=+|-+)\s*$/;
/** Blocks whose lines are never cut, however short. */
const WHOLE_BLOCKS = new Set([
	"blockquote",
	"code",
	"footnoteDefinition",
	"heading",
	"html",
	"table",
]);
/** Nodes a cut may pass between the lines of. */
const OPEN_BLOCKS = new Set(["list", "listItem", "paragraph", "text"]);

type BlockShape = {
	/** Lines inside something a cut would break, such as code. */
	whole: Set<number>;
	/** Each numbered item's line, with its number and the line its list starts on. */
	numbered: Map<number, { number: number; listLine: number }>;
};

function blockShape(block: string): BlockShape {
	const shape: BlockShape = { whole: new Set(), numbered: new Map() };
	const visit = (node: MarkdownNode) => {
		const { position, type } = node;
		if (!position) return;
		const first = position.start.line - 1;
		const last = position.end.line - 1;
		if (WHOLE_BLOCKS.has(type) || (first !== last && !OPEN_BLOCKS.has(type))) {
			for (let line = first; line <= last; line++) shape.whole.add(line);
			return;
		}
		if (node.type === "list" && node.ordered) {
			node.children.forEach((item, index) => {
				if (!item.position) return;
				shape.numbered.set(item.position.start.line - 1, {
					number: (node.start ?? 1) + index,
					listLine: first,
				});
			});
		}
		if ("children" in node) node.children.forEach(visit);
	};
	parseMarkdown(block).children.forEach(visit);
	return shape;
}

/** A Markdown block cut at each line that is only a web link, or null when none is. */
export function linkLines(block: string): BlockPart[] | null {
	if (!block.includes("://")) return null;
	const lines = block.split("\n");
	const urls = lines.map((line, index) => {
		const next = lines[index + 1] ?? "";
		// What follows would read as code or a heading's rule once cut from this line.
		return INDENTED_CODE.test(line) ||
			INDENTED_CODE.test(next) ||
			HEADING_RULE.test(next)
			? null
			: loneWebLink(line);
	});
	if (!urls.some(Boolean)) return null;
	const { numbered, whole } = blockShape(block);
	const parts: BlockPart[] = [];
	let words: string[] = [];
	let wordsStart = 0;
	const endWords = () => {
		if (words.some((line) => line.trim())) {
			parts.push({ kind: "text", text: words.join("\n") });
		}
		words = [];
	};
	lines.forEach((line, index) => {
		const url = whole.has(index) ? null : urls[index];
		if (url) {
			endWords();
			wordsStart = index + 1;
			parts.push({ kind: "link", text: line, url });
			return;
		}
		const item = numbered.get(index);
		// A list cut in two counts on from where it was.
		words.push(
			item && item.listLine < wordsStart
				? line.replace(/^(\s*)\d+/, `$1${item.number}`)
				: line,
		);
	});
	endWords();
	return parts.some((part) => part.kind === "link") ? parts : null;
}

/** The parts to draw: a link with no card stays in the words around it. */
export function partsToDraw(
	parts: readonly BlockPart[],
	hasCard: (url: string) => boolean,
): BlockPart[] {
	const drawn: BlockPart[] = [];
	for (const part of parts) {
		if (part.kind === "link" && hasCard(part.url)) {
			drawn.push(part);
			continue;
		}
		const last = drawn.at(-1);
		if (last?.kind === "text") {
			drawn[drawn.length - 1] = {
				kind: "text",
				text: `${last.text}\n${part.text}`,
			};
		} else {
			drawn.push({ kind: "text", text: part.text });
		}
	}
	return drawn;
}
