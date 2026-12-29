import { describe, expect, test } from "bun:test";
import { PAGE, versionUrl } from "./stand-in.test-support";
import { openLine, shownLine } from "./timing";

describe("timing lines", () => {
	test("say how a page opened and where the time went", () => {
		expect(
			openLine({
				via: "calls",
				ok: true,
				ms: 412.4,
				parts: { start: 151.2, status: 130, history: 131 },
			}),
		).toBe(
			"[fleet-pages] opened by calls in 412 ms (status 130 ms, history 131 ms, start 151 ms)",
		);
		expect(shownLine({ ms: 18.6, isAhead: true })).toBe(
			"[fleet-pages] shown 19 ms after the click, loaded ahead",
		);
	});

	test("hold no title, page or address, whatever they are given", () => {
		const secrets = ["Invented page", PAGE, versionUrl(1)];
		for (const secret of secrets) {
			const parts = { ask: secret, [secret]: 1 };
			const timing = { via: secret, ok: secret, ms: secret, parts };
			const lines = [
				openLine(timing as unknown as Parameters<typeof openLine>[0]),
				shownLine({ ms: secret, isAhead: secret } as unknown as Parameters<
					typeof shownLine
				>[0]),
			];
			for (const line of lines) expect(line).not.toContain(secret);
		}
	});
});
