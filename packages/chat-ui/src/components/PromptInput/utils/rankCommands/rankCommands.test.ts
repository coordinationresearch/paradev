import { describe, expect, it } from "bun:test";
import type { PromptInputCommand } from "../../types";
import { rankCommands } from "./rankCommands";

function command(
	id: string,
	extra: Partial<PromptInputCommand> = {},
): PromptInputCommand {
	return { id, title: `/${id}`, onSelect: () => {}, ...extra };
}

function ids(commands: PromptInputCommand[]): string[] {
	return commands.map((entry) => entry.id);
}

describe("rankCommands", () => {
	it("puts the command named exactly by the query ahead of longer ones it starts", () => {
		const ranked = rankCommands(
			[
				command("mcp:notion:make-a-page"),
				command("mcp"),
				command("superset-mcp"),
			],
			"mcp",
		);
		expect(ids(ranked)).toEqual([
			"mcp",
			"mcp:notion:make-a-page",
			"superset-mcp",
		]);
	});

	it("finds a command by an alias, and by a word of its description", () => {
		const commands = [
			command("new", { searchAliases: ["clear", "reset"] }),
			command("resume", { description: "Chat history" }),
			command("compact"),
		];
		expect(ids(rankCommands(commands, "clear"))).toEqual(["new"]);
		expect(ids(rankCommands(commands, "hist"))).toEqual(["resume"]);
		expect(ids(rankCommands(commands, "cmpt"))).toEqual(["compact"]);
		expect(ids(rankCommands(commands, "mpt"))).toEqual([]);
	});

	it("searches descriptions only when no name or alias matches", () => {
		const commands = [
			command("model", { description: "Choose the model" }),
			command("effort", { description: "Set the model's effort" }),
		];
		expect(ids(rankCommands(commands, "model"))).toEqual(["model"]);
		expect(ids(rankCommands(commands, "choose"))).toEqual(["model"]);
	});

	it("leads with the group of the best match, and with the first group on a tie", () => {
		const commands = [
			command("app:resume", { title: "/resume", group: "App" }),
			command("app:preview", { title: "/preview", group: "App" }),
			command("review", { group: "Agent" }),
		];
		expect(ids(rankCommands(commands, "re"))).toEqual([
			"app:resume",
			"app:preview",
			"review",
		]);
		expect(ids(rankCommands(commands, "rev"))).toEqual([
			"review",
			"app:preview",
		]);
	});

	it("offers nothing once arguments are being typed", () => {
		expect(rankCommands([command("fork")], "fork ")).toEqual([]);
	});

	it("matches only a name or alias that starts with the query when prefixOnly", () => {
		const commands = [
			command("trpc-compat", { description: "Check tmp files" }),
			command("code-review"),
			command("slack:test-slack-app", { searchAliases: ["tester"] }),
			command("$autumn"),
		];
		expect(ids(rankCommands(commands, "tmp", { prefixOnly: true }))).toEqual(
			[],
		);
		expect(ids(rankCommands(commands, "cod", { prefixOnly: true }))).toEqual([
			"code-review",
		]);
		expect(ids(rankCommands(commands, "test", { prefixOnly: true }))).toEqual([
			"slack:test-slack-app",
		]);
		expect(ids(rankCommands(commands, "aut", { prefixOnly: true }))).toEqual([
			"$autumn",
		]);
		expect(
			ids(rankCommands(commands, "test-sl", { prefixOnly: true })),
		).toEqual(["slack:test-slack-app"]);
		expect(ids(rankCommands(commands, "tmp"))).toEqual(["trpc-compat"]);
	});

	it("finds a computer by the alias for its number when prefixOnly, and still no skill for a path", () => {
		const commands = [
			command("Mac128", { title: "Mac128", searchAliases: ["128"] }),
			command("Mac64", { title: "Mac64", searchAliases: ["64"] }),
			command("Studio32", { title: "Studio32", searchAliases: ["64"] }),
			command("trpc-compat"),
		];
		const ranked = (query: string) =>
			ids(rankCommands(commands, query, { prefixOnly: true }));
		expect(ranked("128")).toEqual(["Mac128"]);
		expect(ranked("64")).toEqual(["Mac64", "Studio32"]);
		expect(ranked("28")).toEqual([]);
		expect(ranked("tmp")).toEqual([]);
	});

	it("ranks a $ skill whose name starts with the query first", () => {
		const commands = [
			command("$mobile-demo-film", { title: "$mobile-demo-film" }),
			command("$find-skills", { title: "$find-skills" }),
		];
		expect(ids(rankCommands(commands, "fi", { prefixOnly: true }))).toEqual([
			"$find-skills",
			"$mobile-demo-film",
		]);
	});
});
