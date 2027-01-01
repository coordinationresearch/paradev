import { expect, test } from "bun:test";
import { withinMs } from "./withinMs";

test("a call that never settles fails after its time", async () => {
	const never = withinMs(5, () => new Promise<never>(() => {}));
	await expect(never).rejects.toThrow("No answer in 5 ms");
	expect(await withinMs(5, async () => "answer")).toBe("answer");
});
