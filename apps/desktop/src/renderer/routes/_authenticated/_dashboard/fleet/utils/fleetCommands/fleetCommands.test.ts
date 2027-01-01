import { beforeEach, describe, expect, test } from "bun:test";
import { rankCommands } from "renderer/commandPalette/core/rankCommands";
import type { CommandContext } from "renderer/commandPalette/core/types";
import { useFleetSettings } from "../fleetSettings";
import { fleetProvider } from "./fleetCommands";

const context = (workspaceType?: "local" | "worktree" | "session") =>
	({
		workspace: workspaceType
			? { id: "w", name: "⭐ ✋ ✨ Lag ⏳ 5m", workspaceType }
			: null,
	}) as CommandContext;
const ids = (type?: "local" | "worktree" | "session") =>
	fleetProvider.provide(context(type)).map(({ id }) => id);

describe("the fork's commands in ⌘K", () => {
	beforeEach(() =>
		useFleetSettings.setState({ showsMacs: false, isClean: false }),
	);

	test("move and merge need a session open, the switch doesn't", () => {
		expect(ids("worktree")).toEqual([
			"fleet.toggleRowMacs",
			"fleet.toggleClean",
			"fleet.move:w",
			"fleet.merge:w",
		]);
		for (const type of ["local", "session", undefined] as const)
			expect(ids(type)).toEqual(["fleet.toggleRowMacs", "fleet.toggleClean"]);
	});

	test("each is found by its name and by what the user'd call it", () => {
		const commands = fleetProvider.provide(context("worktree"));
		const first = (query: string) => rankCommands(commands, query)[0]?.id;
		expect(first("move")).toBe("fleet.move:w");
		expect(first("codex")).toBe("fleet.move:w");
		expect(first("merge")).toBe("fleet.merge:w");
		expect(first("combine")).toBe("fleet.merge:w");
		expect(first("wifi")).toBe("fleet.toggleRowMacs");
		expect(first("remote")).toBe("fleet.toggleRowMacs");
		expect(rankCommands(commands, "fleet")).toHaveLength(4);
	});

	test("the switch flips what Settings, Fleet shows", () => {
		const [toggle] = fleetProvider.provide(context());
		toggle?.run?.(context());
		expect(useFleetSettings.getState().showsMacs).toBe(true);
		toggle?.run?.(context());
		expect(useFleetSettings.getState().showsMacs).toBe(false);
	});
});
