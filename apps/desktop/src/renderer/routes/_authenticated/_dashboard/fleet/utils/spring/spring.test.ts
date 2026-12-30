import { expect, test } from "bun:test";
import { SPRINGS } from "./spring";

const points = (easing: string) =>
	easing.slice("linear(".length, -1).split(", ").map(Number);

test("each spring starts at 0, ends at 1 and hardly passes it", () => {
	for (const { ms, easing } of Object.values(SPRINGS)) {
		const values = points(easing);
		expect(values[0]).toBe(0);
		expect(values.at(-1)).toBe(1);
		expect(Math.max(...values)).toBeLessThan(1.01);
		expect(ms).toBeGreaterThan(300);
		expect(ms).toBeLessThan(700);
	}
});
