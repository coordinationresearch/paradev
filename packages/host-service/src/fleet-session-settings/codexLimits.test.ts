import { expect, test } from "bun:test";
import { codexLimits } from "./codexLimits";

const NOW = Date.parse("2026-01-05T10:00:00.000Z");
const inHours = (hours: number) => NOW / 1000 + hours * 3600;
const row = (rate_limits: object | null) =>
	JSON.stringify({
		type: "event_msg",
		payload: { type: "token_count", info: null, rate_limits },
	});
const session = { used_percent: 41.6, window_minutes: 300 };
const weekly = {
	used_percent: 3,
	window_minutes: 10_080,
	resets_at: inHours(20),
};

test("takes the last limits, without a window that is over", () => {
	expect(
		codexLimits(
			[
				row(null),
				row({
					primary: { ...session, resets_at: inHours(-1) },
					secondary: weekly,
				}),
				row({ primary: { ...weekly, used_percent: 2 } }),
			],
			NOW,
		),
	).toEqual([
		{
			id: "secondary",
			label: "Weekly",
			usedPercent: 3,
			resetsAt: new Date(inHours(20) * 1000),
		},
	]);
	expect(
		codexLimits([row({ primary: { ...session, resets_at: inHours(1) } })], NOW),
	).toMatchObject([{ label: "Session (5h)", usedPercent: 42 }]);
});
