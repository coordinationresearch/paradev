import { describe, expect, it } from "bun:test";
import type { PromptInputCommand } from "../../types";
import { rankCommands } from "../rankCommands";
import { matchSpacedCommand, typedCommand } from "./typedCommand";

const command = (title: string): PromptInputCommand => ({
	id: title,
	title,
	typed: "model",
	variant: title.includes(" "),
	inline: true,
	onSelect: () => {},
});
const COMMANDS = [
	command("Opus"),
	command("Opus Low"),
	command("Opus High"),
	command("Sonnet"),
	command("Sonnet High"),
	command("Sonnet xHigh"),
	command("Sol"),
	{ ...command("/review"), typed: undefined },
];
const titles = (query: string, prefixOnly = false) =>
	rankCommands(COMMANDS, query, { prefixOnly }).map(({ title }) => title);

function typedPast(text: string) {
	const found = typedCommand(text, "message", COMMANDS);
	return (
		found && {
			title: found.command.title,
			rest: text.slice(0, found.start) + text.slice(found.end),
		}
	);
}

describe("ranking typed commands", () => {
	it("offers a title with a space only once the query has one", () => {
		expect(titles("so")).toEqual(["Sonnet", "Sol"]);
		expect(titles("sonnet ")).toEqual([
			"Sonnet",
			"Sonnet High",
			"Sonnet xHigh",
		]);
		expect(titles("SONNET  h")).toEqual(["Sonnet High"]);
	});

	it("offers nothing for another command's arguments", () => {
		expect(titles("review the")).toEqual([]);
		expect(titles("sonnet fix")).toEqual([]);
	});
});

describe("matchSpacedCommand", () => {
	it("reads the name and the start of the effort in the middle of a sentence", () => {
		expect(matchSpacedCommand("fix it /sonnet h", "message", "")).toMatchObject(
			{
				leadOffset: 7,
				matchingString: "sonnet h",
				replaceableString: "/sonnet h",
			},
		);
	});

	it("leaves a path and a caret inside a word alone", () => {
		expect(matchSpacedCommand("read /opus/notes h", "message", "")).toBeNull();
		expect(matchSpacedCommand("fix /sonnet h", "message", "elp")).toBeNull();
		expect(matchSpacedCommand("/sonnet h", "none", "")).toBeNull();
	});
});

describe("typedCommand", () => {
	it("picks the name once the next word can't be an effort", () => {
		expect(typedPast("/sonnet f")).toEqual({ title: "Sonnet", rest: "f" });
		expect(typedPast("fix it /opus ho")).toEqual({
			title: "Opus",
			rest: "fix it ho",
		});
	});

	it("picks the effort once a space ends it", () => {
		expect(typedPast("/sonnet high ")).toEqual({
			title: "Sonnet High",
			rest: "",
		});
		expect(typedPast("/opus high-")).toEqual({ title: "Opus", rest: "high-" });
	});

	it("waits while an effort may still follow", () => {
		expect(typedPast("/sonnet ")).toBeNull();
		expect(typedPast("/sonnet hi")).toBeNull();
		expect(typedPast("/sonnet high")).toBeNull();
	});

	it("picks nothing for a path, another command or a word in the text", () => {
		expect(typedPast("read /opus/notes a")).toBeNull();
		expect(typedPast("/review the")).toBeNull();
		expect(typedPast("and/opus a")).toBeNull();
		expect(typedCommand("/opus a", "none", COMMANDS)).toBeNull();
	});
});
