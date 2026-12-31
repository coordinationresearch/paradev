import { beforeEach, describe, expect, test } from "bun:test";
import {
	LuBug,
	LuListChecks,
	LuMap,
	LuSparkles,
	LuWrench,
} from "react-icons/lu";
import { TYPE_MARKS, useWorkspaceTypes } from "./typeMark";

describe("the five marks", () => {
	test.each([
		["bug", "Bug", LuBug],
		["feature", "Feature", LuSparkles],
		["plan", "Plan", LuMap],
		["upkeep", "Upkeep", LuWrench],
		["task", "Task", LuListChecks],
	] as const)("%s has the launcher's icon and no color", (type, label, Icon) => {
		expect(TYPE_MARKS[type]).toEqual({ label, Icon });
	});
});

describe("useWorkspaceTypes", () => {
	const { setTypes, typeOf } = useWorkspaceTypes.getState();
	beforeEach(() => setTypes([]));

	test("the same id on two Macs keeps each Mac's type", () => {
		setTypes([
			{ id: "w", hostId: "mac-a", type: "bug" },
			{ id: "w", hostId: "mac-b", type: "plan" },
		]);
		expect(typeOf({ id: "w", hostId: "mac-a" })).toBe("bug");
		expect(typeOf({ id: "w", hostId: "mac-b" })).toBe("plan");
		expect(typeOf({ id: "w", hostId: "mac-c" })).toBeNull();
	});

	test("a row with no Mac is for every Mac, after a row that names one", () => {
		setTypes([
			{ id: "w", hostId: null, type: "task" },
			{ id: "w", hostId: "mac-b", type: "plan" },
		]);
		expect(typeOf({ id: "w", hostId: "mac-a" })).toBe("task");
		expect(typeOf({ id: "w", hostId: "mac-b" })).toBe("plan");
	});

	test("a new list drops what it leaves out", () => {
		setTypes([{ id: "w", hostId: "mac-a", type: "bug" }]);
		setTypes([]);
		expect(typeOf({ id: "w", hostId: "mac-a" })).toBeNull();
	});
});
