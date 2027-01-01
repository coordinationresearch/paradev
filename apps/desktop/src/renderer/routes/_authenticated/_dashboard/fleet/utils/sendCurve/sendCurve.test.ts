import { expect, test } from "bun:test";
import { LASTS, sendAt } from "./sendCurve";

const box = { left: 100, top: 500, width: 600, height: 40 };
const bubble = { left: 560, top: 420, width: 140, height: 36 };

test("a sent message starts as the box and ends as its bubble", () => {
	const start = sendAt(box, bubble, 0);
	expect(start).toMatchObject({ ...box, scale: 1, open: 1 });
	expect(sendAt(box, bubble, LASTS)).toMatchObject({ ...bubble, scale: 1 });
});

test("it never goes below the box it left", () => {
	const lower = { ...bubble, top: 700 };
	for (let seconds = 0; seconds < LASTS; seconds += 0.01) {
		const { top, height, scale } = sendAt(box, lower, seconds);
		expect(top + (height * scale) / 2).toBeLessThanOrEqual(520.001);
	}
});
