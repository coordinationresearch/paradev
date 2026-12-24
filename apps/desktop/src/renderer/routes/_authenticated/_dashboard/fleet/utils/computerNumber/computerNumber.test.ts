import { expect, test } from "bun:test";
import { computerNumber } from "./computerNumber";

test("only the number a name ends in", () => {
	expect(computerNumber("Mac128")).toEqual(["128"]);
	expect(computerNumber("Mac Studio 64")).toEqual(["64"]);
	expect(computerNumber("Laptop")).toEqual([]);
	expect(computerNumber("M4 Mini")).toEqual([]);
});
