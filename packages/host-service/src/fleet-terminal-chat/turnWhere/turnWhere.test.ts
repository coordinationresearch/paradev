import { afterAll, describe, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { turnWhere } from "./turnWhere";

const folder = mkdtempSync(join(tmpdir(), "turn-where-"));
afterAll(() => rmSync(folder, { recursive: true }));

function script(name: string, lines: string): string {
	const path = join(folder, name);
	writeFileSync(path, `import json, sys\n${lines}\n`);
	return path;
}
const ASKED = { files: ["a.ts", "/b/c.ts"], cwd: "/repo", since: 5_000 };

describe("turnWhere", () => {
	test("asks about whole paths, in seconds", async () => {
		const path = script(
			"echo.py",
			`got = json.load(sys.stdin)
ok = got == {"files": ["/repo/a.ts", "/b/c.ts"], "since": 5}
print(json.dumps({"landed": {"state": "yes" if ok else "no"}, "mac": {"state": "no", "app": "Fleet"}, "phone": {"state": "yes", "app": "Fleet"}}))`,
		);
		expect(await turnWhere(ASKED, path)).toEqual({
			landed: { state: "yes" },
			mac: { state: "no" },
			phone: { state: "yes" },
		});
	});

	test("says unknown when the script fails", async () => {
		const quiet = spyOn(console, "error").mockImplementation(() => {});
		const unknown = { landed: { state: "unknown" as const } };
		const fails = script("fails.py", "sys.exit(1)");
		const odd = script("odd.py", 'print(\'{"landed": {"state": "soon"}}\')');
		expect(await turnWhere(ASKED, fails)).toEqual(unknown);
		expect(await turnWhere(ASKED, odd)).toEqual(unknown);
		quiet.mockRestore();
	});

	test("says nothing on a host without the script, or about no files", async () => {
		expect(await turnWhere(ASKED, join(folder, "none.py"))).toEqual({});
		const path = script("never.py", "sys.exit(1)");
		expect(await turnWhere({ ...ASKED, files: [] }, path)).toEqual({});
	});
});
