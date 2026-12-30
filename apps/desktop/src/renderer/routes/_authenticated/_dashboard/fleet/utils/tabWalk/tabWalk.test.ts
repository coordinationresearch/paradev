import { describe, expect, test } from "bun:test";
import { type TabArea, tabWalkStop } from "./tabWalk";

const walk = (area: TabArea, activeId: string, step: 1 | -1) =>
	tabWalkStop({
		center: { ids: ["chat", "shell"], activeId },
		right: { ids: ["page", "site"], activeId },
		area,
		step,
	});

describe("tabWalkStop", () => {
	test("goes from the last main tab into the right sidebar and back", () => {
		expect(walk("center", "chat", 1)).toEqual({ area: "center", id: "shell" });
		expect(walk("center", "shell", 1)).toEqual({ area: "right", id: "page" });
		expect(walk("right", "page", -1)).toEqual({ area: "center", id: "shell" });
	});

	test("wraps at both ends", () => {
		expect(walk("right", "site", 1)).toEqual({ area: "center", id: "chat" });
		expect(walk("center", "chat", -1)).toEqual({ area: "right", id: "site" });
	});

	test("reaches the only tab, in a right sidebar that's closed", () => {
		const center = { ids: [], activeId: null };
		const right = { ids: ["page"], activeId: "page" };
		for (const step of [1, -1] as const) {
			expect(tabWalkStop({ center, right, area: "center", step })).toEqual({
				area: "right",
				id: "page",
			});
		}
	});

	test("a lone tab stays", () => {
		const right = { ids: [], activeId: null };
		const center = { ids: ["chat"], activeId: "chat" };
		expect(tabWalkStop({ center, right, area: "center", step: 1 })).toBeNull();
	});
});
