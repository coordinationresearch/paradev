import { expect, test } from "bun:test";
import { createReadQueue } from "./readQueue";

test("a burst of asks during a read makes one more read, after it", async () => {
	const runs: string[] = [];
	let finish = () => {};
	const held = new Promise<void>((resolve) => {
		finish = resolve;
	});
	const read = createReadQueue(async (kind) => {
		runs.push(kind);
		if (runs.length === 1) await held;
		if (kind === "older") throw new Error("no answer");
	});
	const first = read("newer");
	await Promise.resolve();
	const burst = [1, 2, 3].map(() => read("newer"));
	const older = read("older");
	expect(runs).toEqual(["newer"]);
	finish();
	await Promise.all([first, ...burst]);
	await expect(older).rejects.toThrow("no answer");
	await read("newer");
	expect(runs).toEqual(["newer", "newer", "older", "newer"]);
});
