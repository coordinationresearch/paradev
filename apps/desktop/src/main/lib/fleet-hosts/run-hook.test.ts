import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { hookCommand } from "./run-hook";

describe("hookCommand on this Mac", () => {
	const home = mkdtempSync(join(tmpdir(), "fleet-hook-"));
	afterAll(() => rmSync(home, { recursive: true }));
	const hookPath = () => hookCommand(["said"], null, home)[1][0];
	const install = (path: string) => {
		const file = join(home, path);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, "");
		return file;
	};

	test("runs the public installer's hook, unless the Mac has its own", () => {
		const own = join(home, ".claude/hooks/session-stage.py");
		expect(hookPath()).toBe(own);
		const installed = install(".claude/hooks/fleet/session-stage.py");
		expect(hookPath()).toBe(installed);
		install(".claude/hooks/session-stage.py");
		expect(hookPath()).toBe(own);
	});
});
