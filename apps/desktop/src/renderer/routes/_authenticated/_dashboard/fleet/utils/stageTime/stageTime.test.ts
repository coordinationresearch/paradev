import { describe, expect, test } from "bun:test";
import { finishIn, stageTime } from "./stageTime";

const clock = (hour: number, minute: number, day = 30) =>
	new Date(2026, 11, day, hour, minute).getTime();
/** 12:47 AM, when the reply was written. */
const AT = clock(0, 47);

describe("stageTime", () => {
	test.each([
		[clock(0, 47), "15m left, done in ~55m"],
		[clock(0, 57), "5m left, done in ~45m"],
		[clock(1, 2), "due now, done in ~40m"],
		[clock(1, 12), "10m late, done in ~30m"],
		[clock(1, 40), "30m late"],
		[clock(3, 2), "2h late"],
	])("counts down, then says how late it is (%#)", (now, text) => {
		expect(stageTime("until 1:02, done ~1:40", AT, now)?.text).toBe(text);
	});

	test.each([
		["past midnight", "until 12:10", clock(23, 50, 29), "20m left"],
		["24-hour", "until 17:47", clock(17, 30), "20m left"],
		["AM or PM", "until 9:00 PM", clock(13, 0), "8h left"],
		["just passed when written", "until 4:35", clock(17, 10), "30m late"],
		["just passed, 24-hour", "until 17:00", clock(17, 10), "10m late"],
		["just passed, PM", "until 5:00 PM", clock(17, 10), "10m late"],
	])("reads a time %s from when the reply was written", (_, until, at, text) => {
		expect(stageTime(until, at, at)?.text).toBe(text);
	});

	test("keeps the clock time across a daylight saving change", () => {
		// 60 days cross a change in every zone that has one in spring.
		for (let day = 1; day <= 60; day++) {
			const at = new Date(2026, 2, day, 0, 50).getTime();
			const due = new Date(2026, 2, day, 4, 10).getTime();
			expect(stageTime("until 4:10 AM", at, due)?.text).toBe("due now");
		}
	});

	test("reads a finish from the time before it", () => {
		const at = clock(23, 50, 29);
		const said = (until: string) => stageTime(until, at, at);
		expect(said("until 12:30 AM, done by 12:10 AM")?.text).toBe(
			"40m left, done in ~20m",
		);
		expect(said("until 1:00, done ~8:00")?.text).toBe(
			"1.2h left, done in ~8.2h",
		);
		expect(
			said("until 11:55 PM, done ~12:20 AM")?.exact.replace(/\s/g, " "),
		).toBe("Until Dec 29, 2026 at 11:55 PM, done ~Dec 30, 2026 at 12:20 AM");
	});

	test("has the exact times for the hover", () => {
		expect(
			stageTime("until 1:02, done ~1:40", AT, AT)?.exact.replace(/\s/g, " "),
		).toBe("Until Dec 30, 2026 at 1:02 AM, done ~1:40 AM");
	});

	test.each([
		"",
		"until tomorrow 9:00",
		"until the build lands",
		"until 27:10",
	])("leaves %p as written", (until) => {
		expect(stageTime(until, AT, AT)).toBeNull();
	});
});

test("a finish that has passed says nothing", () => {
	expect(finishIn(48)).toBe("done in ~50m");
	expect(finishIn(90)).toBe("done in ~1.5h");
	expect(finishIn(0)).toBe("");
	expect(finishIn(null)).toBe("");
});
