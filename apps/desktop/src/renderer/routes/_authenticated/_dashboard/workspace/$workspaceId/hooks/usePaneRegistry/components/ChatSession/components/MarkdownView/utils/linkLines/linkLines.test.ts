import { describe, expect, test } from "bun:test";
import { linkLines, partsToDraw } from "./linkLines";

const A = "https://a.example.com/one";
const B = "https://b.example.com/two";
const text = (words: string) => ({ kind: "text" as const, text: words });
const link = (url: string, line = url) => ({
	kind: "link" as const,
	text: line,
	url,
});

describe("linkLines", () => {
	test("cuts a paragraph and a list at the lines that are only a link", () => {
		expect(linkLines(`The post:\n${A}\nand more`)).toEqual([
			text("The post:"),
			link(A),
			text("and more"),
		]);
		expect(linkLines(`- first\n- ${A}\n- ${B}`)).toEqual([
			text("- first"),
			link(A, `- ${A}`),
			link(B, `- ${B}`),
		]);
	});

	test("leaves a link in a sentence, a table, a quote and code alone", () => {
		for (const block of [
			`Read ${A} first.`,
			`| Site |\n| --- |\n| ${A} |`,
			`> ${A}`,
			`\`\`\`\n${A}\n\`\`\``,
			`- run it:\n  \`\`\`sh\n  ${A}\n  \`\`\``,
			`\`\`\`\n\`\`\`not the end\n${A}\n\`\`\``,
			`Run \`one\n${A}\ntwo\` now`,
			`**bold\n${A}\nstill bold**`,
			`    ${A}`,
			`${A}\n---`,
			`- ${A}\n    - under it`,
		]) {
			expect(linkLines(block)).toBeNull();
		}
	});

	test("a numbered list goes on counting after a card", () => {
		expect(linkLines(`1. one\n1. ${A}\n1. three\n1. four`)).toEqual([
			text("1. one"),
			link(A, `1. ${A}`),
			text("3. three\n4. four"),
		]);
		expect(linkLines(`${A}\n\n1. one\n1. two`)?.at(-1)).toEqual(
			text("\n1. one\n1. two"),
		);
	});

	test("a link after a closed fence is a link again", () => {
		expect(
			linkLines(`- run:\n  \`\`\`\n  ls\n  \`\`\`\n- ${A}`)?.at(-1),
		).toEqual(link(A, `- ${A}`));
	});
});

test("a link with no card stays in the words around it", () => {
	const block = `The post:\n${A}\nand\n${B}\ndone`;
	const parts = linkLines(block) ?? [];
	expect(partsToDraw(parts, () => false)).toEqual([text(block)]);
	expect(partsToDraw(parts, (url) => url === B)).toEqual([
		text(`The post:\n${A}\nand`),
		link(B),
		text("done"),
	]);
});
