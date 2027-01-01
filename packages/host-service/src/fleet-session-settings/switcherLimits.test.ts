import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { switcherLimits } from "./switcherLimits";

test("reads the limits of the account whose folder the session runs from", () => {
	const root = join(
		mkdtempSync(join(tmpdir(), "switcher-")),
		".claude-swap-backup",
	);
	mkdirSync(join(root, "cache"), { recursive: true });
	const weekly = (pct: number) => ({
		seven_day: { pct, resets_at: "2026-01-06T10:00:00+00:00" },
		five_hour: { pct: 9, resets_at: "2026-01-05T09:00:00+00:00" },
	});
	writeFileSync(
		join(root, "cache", "usage.json"),
		JSON.stringify({
			accounts: {
				1: { lastGood: weekly(97) },
				10: { lastGood: weekly(22) },
				11: { lastGood: null },
			},
		}),
	);
	const now = Date.parse("2026-01-05T10:00:00Z");
	const of = (folder: string) =>
		switcherLimits(join(root, "sessions", folder, "projects/p/s.jsonl"), now);
	expect(of("10-a_b.c")).toEqual([
		{
			id: "seven_day",
			label: "Weekly",
			usedPercent: 22,
			resetsAt: new Date("2026-01-06T10:00:00Z"),
		},
	]);
	expect(of("11-a_b.c")).toBeNull();
	expect(switcherLimits("/Users/me/.claude/projects/p/s.jsonl")).toBeNull();
});
