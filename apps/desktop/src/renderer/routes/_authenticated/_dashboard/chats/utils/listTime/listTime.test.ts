import { describe, expect, test } from "bun:test";
import { listTime } from "./listTime";

const now = new Date(2026, 10, 16, 15, 0);

describe("listTime", () => {
	test("this week counts back, older is a date", () => {
		expect(listTime(new Date(2026, 10, 16, 14, 41), now)).toBe("19m ago");
		expect(listTime(new Date(2026, 10, 13, 9, 0), now)).toBe("3d ago");
		expect(listTime(new Date(2026, 10, 1, 9, 0), now)).toBe("Nov 1");
		expect(listTime(new Date(2025, 10, 1, 9, 0), now)).toMatch(/2025/);
	});
});
