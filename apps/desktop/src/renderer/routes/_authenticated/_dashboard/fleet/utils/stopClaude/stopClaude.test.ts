import { expect, test } from "bun:test";
import { stopClaude } from "./stopClaude";

const LINE = "─".repeat(40);
const box = (...rows: string[]) =>
	["done", LINE, `❯\u00a0${rows.join("\n  ")}`, LINE, "  manual mode on"].join(
		"\n",
	);
const EMPTY = box("");
const MESSAGE =
	"A question about boats, long enough to wrap.\nTell me a story.";
const GIVEN_BACK = box(
	"A question about boats, long",
	"enough to wrap.",
	"Tell me a story.",
);
const ESC = "\x1b";
const CLEAR = "\x15";

/** Claude's terminal, which shows each of `screens` once and then the last. Null can't be read. */
function claude(
	screens: (string | null)[],
	{ rejects = false, eventAt = (): number => 1 } = {},
) {
	const written: string[] = [];
	const client = {
		terminal: {
			snapshot: {
				query: async () => {
					const text = screens.length > 1 ? screens.shift() : screens[0];
					if (text == null) throw new Error("no screen");
					return { text };
				},
			},
			writeInput: {
				mutate: async ({ data }: { data: string }) => {
					written.push(data);
					if (rejects && data !== ESC) throw new Error("no link");
				},
			},
		},
	} as unknown as Parameters<typeof stopClaude>[0]["client"];
	const stop = () =>
		stopClaude({
			client,
			workspaceId: "w",
			terminalId: "t",
			messages: ["Earlier", MESSAGE],
			lastEventAt: eventAt,
			wait: async () => {},
		});
	return { stop, written, client };
}

test("gives back a wrapped message, a key for each row it's drawn on", async () => {
	const { stop, written } = claude([EMPTY, EMPTY, GIVEN_BACK, EMPTY]);
	expect(await stop()).toEqual({ words: MESSAGE, isLeft: false, after: 1 });
	expect(written).toEqual([ESC, CLEAR.repeat(3)]);
});

test("only stops it when the box had words, messages waited, or it can't be read", async () => {
	const queue = box("Press up to edit queued messages");
	for (const before of [box("half a thought"), queue, null]) {
		const { stop, written } = claude([before, GIVEN_BACK]);
		expect(await stop()).toBeNull();
		expect(written).toEqual([ESC]);
	}
});

test("doesn't wait for the first look before Esc", async () => {
	const { stop, written, client } = claude([EMPTY]);
	let answer = (_: { text: string }) => {};
	const late = new Promise<{ text: string }>((done) => {
		answer = done;
	});
	client.terminal.snapshot.query = (() => late) as never;
	const stopped = stop();
	for (let ticks = 0; ticks < 10; ticks++) await Promise.resolve();
	expect(written).toEqual([ESC]);
	answer({ text: GIVEN_BACK });
	expect(await stopped).toBeNull();
	expect(written).toEqual([ESC]);
});

test("leaves other words alone, and a paste where it is", async () => {
	const other = claude([EMPTY, box("Tell me a story.")]);
	expect(await other.stop()).toBeNull();
	const paste = claude([EMPTY, box("[Pasted text #3 +1 lines]")]);
	expect(await paste.stop()).toEqual({ words: null, isLeft: true, after: 1 });
	expect([...other.written, ...paste.written]).toEqual([ESC, ESC]);
});

test("clears nothing after a new event until the box is seen again", async () => {
	const times = [1, 2];
	const { stop } = claude([EMPTY, GIVEN_BACK, GIVEN_BACK, EMPTY], {
		eventAt: () => times.shift() ?? 2,
	});
	expect(await stop()).toMatchObject({ words: MESSAGE, after: 2 });
});

test("says what is left, and gives back only what the box lost", async () => {
	const whole = claude([EMPTY, GIVEN_BACK], { rejects: true });
	expect(await whole.stop()).toMatchObject({ words: null, isLeft: true });
	const part = claude([EMPTY, GIVEN_BACK, box("A question")]);
	expect(await part.stop()).toMatchObject({ words: MESSAGE, isLeft: true });
	const unread = claude([EMPTY, GIVEN_BACK, null]);
	expect(await unread.stop()).toMatchObject({ words: MESSAGE, isLeft: true });
});
