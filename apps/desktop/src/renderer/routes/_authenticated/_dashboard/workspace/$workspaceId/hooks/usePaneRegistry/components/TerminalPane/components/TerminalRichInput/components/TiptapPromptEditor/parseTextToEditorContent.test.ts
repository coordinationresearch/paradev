import { describe, expect, it } from "bun:test";
import { parseTextToEditorContent } from "./parseTextToEditorContent";

const linear = { name: "linear", displayName: "Linear", description: "" };

describe("parseTextToEditorContent", () => {
	it("restores a known plugin handle as a plugin mention and paths as file mentions", () => {
		const doc = parseTextToEditorContent("Ask @linear about @src/app.ts", [
			linear,
		]);
		expect(doc.content?.[0]?.content).toEqual([
			{ type: "text", text: "Ask " },
			{ type: "plugin-mention", attrs: { name: "linear", label: "Linear" } },
			{ type: "text", text: " about " },
			{ type: "file-mention", attrs: { path: "src/app.ts", fromText: true } },
		]);
	});

	it("keeps sentence punctuation after a plugin handle as text", () => {
		const doc = parseTextToEditorContent("Ask @linear, then stop.", [linear]);
		expect(doc.content?.[0]?.content).toEqual([
			{ type: "text", text: "Ask " },
			{ type: "plugin-mention", attrs: { name: "linear", label: "Linear" } },
			{ type: "text", text: "," },
			{ type: "text", text: " then stop." },
		]);
	});

	it("reads every handle as a file without a plugin list", () => {
		const doc = parseTextToEditorContent("@linear");
		expect(doc.content?.[0]?.content).toEqual([
			{ type: "file-mention", attrs: { path: "linear", fromText: true } },
		]);
	});

	it("never turns a quoted path into a plugin", () => {
		const doc = parseTextToEditorContent('see @"linear"', [linear]);
		expect(doc.content?.[0]?.content).toEqual([
			{ type: "text", text: "see " },
			{ type: "file-mention", attrs: { path: "linear", fromText: false } },
		]);
	});

	it("leaves a handle glued to a word alone", () => {
		const doc = parseTextToEditorContent("mail avi@linear", [linear]);
		expect(doc.content?.[0]?.content).toEqual([
			{ type: "text", text: "mail avi@linear" },
		]);
	});

	it("Fleet: makes chips of known names alone, and leaves other tokens as text", () => {
		const doc = parseTextToEditorContent(
			"Ask @Ana Ruiz, then @Core about @src/app.ts",
			[],
			[
				{ kind: "person", id: "1", name: "Ana Ruiz" },
				{ kind: "project", id: "2", name: "Core" },
			],
		);
		expect(doc.content?.[0]?.content).toEqual([
			{ type: "text", text: "Ask " },
			{ type: "fleet-name", attrs: { name: "Ana Ruiz" } },
			{ type: "text", text: ", then " },
			{ type: "fleet-name", attrs: { name: "Core" } },
			{ type: "text", text: " about @src/app.ts" },
		]);
	});

	it("Fleet: makes a chip of a session mention", () => {
		const href = "https://app.example.com/workspaces/w1?host=h1";
		const doc = parseTextToEditorContent(`Ask [🔭 Market](${href}).`, [], []);
		expect(doc.content?.[0]?.content).toEqual([
			{ type: "text", text: "Ask " },
			{ type: "fleet-name", attrs: { name: "🔭 Market", href } },
			{ type: "text", text: "." },
		]);
	});
});
