import { describe, expect, test } from "bun:test";
import { clearsAfter } from "./rowSlide";

describe("clearsAfter", () => {
	test("a row that nothing crosses does not wait", () => {
		expect(clearsAfter(0)).toBe(0);
		expect(clearsAfter(-40)).toBe(0);
	});

	test("a longer slide takes longer to clear, and never longer than the slide", () => {
		const short = clearsAfter(44);
		const tall = clearsAfter(300);
		expect(short).toBeGreaterThan(100);
		expect(tall).toBeGreaterThan(short);
		expect(clearsAfter(5000)).toBeLessThanOrEqual(450);
	});
});
