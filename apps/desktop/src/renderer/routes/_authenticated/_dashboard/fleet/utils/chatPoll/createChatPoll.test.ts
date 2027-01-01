import { expect, test } from "bun:test";
import { createChatPoll } from "./createChatPoll";

const tick = () => new Promise((done) => setTimeout(done, 0));

test("a notice reads at once, and one during a read gets a read after it", async () => {
	const reads: (() => void)[] = [];
	const poll = createChatPoll({
		read: () => new Promise((done) => reads.push(done)),
		everyMs: 60_000,
	});
	expect(reads).toHaveLength(1);
	poll.poke();
	poll.poke();
	expect(reads).toHaveLength(1);
	reads[0]?.();
	await tick();
	expect(reads).toHaveLength(2);
	reads[1]?.();
	await tick();
	expect(reads).toHaveLength(2);
	poll.poke();
	expect(reads).toHaveLength(3);
	poll.stop();
	poll.poke();
	reads[2]?.();
	await tick();
	expect(reads).toHaveLength(3);
});

test("without a notice it still reads again", async () => {
	let reads = 0;
	const again = Promise.withResolvers<void>();
	const poll = createChatPoll({
		read: async () => {
			reads++;
			if (reads === 2) again.resolve();
		},
		everyMs: 1,
	});
	await again.promise;
	poll.stop();
	expect(reads).toBe(2);
});
