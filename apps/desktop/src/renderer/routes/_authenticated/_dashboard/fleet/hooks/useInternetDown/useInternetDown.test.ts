import { expect, test } from "bun:test";
import { answersAny } from "./useInternetDown";

const yes = async () => true;
const no = async () => false;
const fails = async () => {
	throw new Error("offline");
};

test("one answer is enough", async () => {
	expect(await answersAny([fails, yes])).toBe(true);
	expect(await answersAny([yes, () => new Promise(() => {})])).toBe(true);
});

test("no answer from any means the internet is down", async () => {
	expect(await answersAny([fails, no])).toBe(false);
});
