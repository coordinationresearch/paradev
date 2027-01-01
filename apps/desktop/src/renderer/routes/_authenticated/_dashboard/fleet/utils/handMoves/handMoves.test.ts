import { expect, test } from "bun:test";
import { duringHandMove, isMovedByHand } from "./handMoves";

const drawn = () => new Promise((resolve) => setTimeout(resolve, 5));

test("a session is moved by hand until its last write is answered, a refused one included", async () => {
	const first = Promise.withResolvers<void>();
	const second = Promise.withResolvers<void>();
	duringHandMove("a", first.promise, 0);
	duringHandMove("a", second.promise, 0);
	expect(isMovedByHand("a")).toBe(true);
	expect(isMovedByHand("b")).toBe(false);

	first.reject(new Error("offline"));
	await drawn();
	expect(isMovedByHand("a")).toBe(true);

	second.resolve();
	await drawn();
	expect(isMovedByHand("a")).toBe(false);
});
