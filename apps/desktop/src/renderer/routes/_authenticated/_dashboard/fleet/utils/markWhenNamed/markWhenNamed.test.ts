import { expect, test } from "bun:test";
import { markWhenNamed } from "./markWhenNamed";

/** Runs it over the names the row shows, one a second, the last one staying. */
async function run(names: (string | undefined)[]) {
	let at = 0;
	const marked: number[] = [];
	await markWhenNamed("urgent", {
		row: () => {
			const name = names[Math.min(at / 1_000, names.length - 1)];
			return name === undefined ? undefined : { name };
		},
		mark: async () => {
			marked.push(at / 1_000);
		},
		now: () => at,
		wait: async (ms) => {
			at += ms;
		},
	});
	return marked;
}

test("waits for the host's name, which an earlier rename would cancel", async () => {
	expect(
		await run([undefined, "New workspace", "New workspace", "🔄 Restart"]),
	).toEqual([3]);
});

test("marks a name that never gets an emoji as it is", async () => {
	expect(await run(["Build fix"])).toEqual([90]);
});

test("leaves a mark set in the meantime", async () => {
	expect(await run(["New workspace", "⭐ 🔄 Restart"])).toEqual([]);
	expect(await run(["New workspace", "🚨 🔄 Restart"])).toEqual([]);
});

test("replaces the mark of a workspace the create reopened", async () => {
	expect(await run(["⭐ 🔄 Restart"])).toEqual([0]);
});

test("gives up on a workspace that never shows", async () => {
	expect(await run([undefined])).toEqual([]);
});
