import { describe, expect, it } from "bun:test";
import type { SlashCommand } from "../../slash-commands";
import { matchingCommands } from "./matchingCommands";

function command(
	name: string,
	kind: SlashCommand["kind"] = "custom",
	argumentHint = "",
): SlashCommand {
	return {
		name,
		aliases: [],
		description: "",
		argumentHint,
		kind,
		source: kind === "builtin" ? "builtin" : "global",
		entryKind: "command",
		trigger: "/",
	};
}

const COMMANDS = [
	command("fresh-plan"),
	command("redesign"),
	command("release"),
	command("research"),
	command("roadmap"),
	command("resume", "builtin", "[session]"),
	command("review", "builtin", "[scope]"),
];

const names = (query: string, commands = COMMANDS) =>
	matchingCommands(commands, query).map(({ name }) => name);

describe("matchingCommands", () => {
	it("puts resume first from /re on", () => {
		for (const query of ["re", "res", "RES", "resu"])
			expect(names(query)[0]).toBe("resume");
		expect(names("res")).toEqual(["resume", "research", "fresh-plan"]);
	});

	it("leaves the order alone when the letters don't lead to resume", () => {
		expect(names("r")[0]).toBe("redesign");
		expect(names("rese")).toEqual(["research"]);
		expect(names("rel")).toEqual(["release"]);
	});

	it("keeps a command typed in full ahead of resume", () => {
		expect(names("res", [...COMMANDS, command("res")])[0]).toBe("res");
	});
});
