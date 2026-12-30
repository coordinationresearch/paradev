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
	{
		rejects = false,
		eventAt = (): number => 1,
		last = MESSAGE,
		isJustSent = false,
	} = {},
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
			last: async () => last,
			isJustSent,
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

test("only stops it when the box had other words, or messages waited", async () => {
	const queue = box("Press up to edit queued messages");
	for (const screens of [[box("half a thought")], [queue, GIVEN_BACK]]) {
		for (const isJustSent of [false, true]) {
			const { stop, written } = claude([...screens], { isJustSent });
			expect(await stop()).toBeNull();
			expect(written).toEqual([ESC]);
		}
	}
});

test("a first look that fails or comes too late loses no message", async () => {
	const long = "A question about boats. ".repeat(40);
	const paste = box("[Pasted text #2]");
	for (const isJustSent of [false, true]) {
		for (const first of [null, GIVEN_BACK]) {
			const short = claude([first, GIVEN_BACK, EMPTY], { isJustSent });
			expect(await short.stop()).toMatchObject({ words: MESSAGE });
		}
		const late = claude([paste], { last: long, isJustSent });
		expect(await late.stop()).toMatchObject({ words: null, isLeft: true });
		expect(late.written).toEqual([ESC]);
	}
	const unread = claude([null, paste, EMPTY], { last: long, isJustSent: true });
	expect(await unread.stop()).toMatchObject({ words: long, isLeft: false });
	const older = claude([null, paste], { last: long });
	expect(await older.stop()).toMatchObject({ words: null, isLeft: true });
	expect(older.written).toEqual([ESC]);
});

test("says nothing about a paste that was there and isn't the user's last message", async () => {
	const { stop, written } = claude([box("[Pasted text #2]")]);
	expect(await stop()).toBeNull();
	expect(written).toEqual([ESC]);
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
	answer({ text: box("half a thought") });
	expect(await stopped).toBeNull();
	expect(written).toEqual([ESC]);
});

test("gives back a long message, which the box draws as a paste", async () => {
	const oneLine = "A question about boats. ".repeat(40);
	const lines = "Boats\nand\nthe\nsea";
	for (const [last, drawn] of [
		[oneLine, "[Pasted text #1]"],
		[`${oneLine}\nTell me.`, "[Pasted text #12 +1 line]"],
		[lines, "[Pasted text #3 +3 lines]"],
	] as const) {
		const { stop, written } = claude([EMPTY, EMPTY, box(drawn), EMPTY], {
			last,
		});
		expect(await stop()).toEqual({ words: last, isLeft: false, after: 1 });
		expect(written).toEqual([ESC, CLEAR]);
		const stuck = claude([EMPTY, box(drawn)], { last, rejects: true });
		expect(await stuck.stop()).toMatchObject({ words: null, isLeft: true });
	}
});

test("leaves other words alone, and a paste that isn't the user's last message", async () => {
	const other = claude([EMPTY, box("Tell me a story.")]);
	expect(await other.stop()).toBeNull();
	expect(other.written).toEqual([ESC]);
	const long = "A question about boats. ".repeat(40);
	for (const [last, drawn] of [
		["/config", "[Pasted text #3]"],
		[long, "[Pasted text #3 +1 line]"],
		[long, "Look at this: [Pasted text #3]"],
	] as const) {
		const { stop, written } = claude([EMPTY, box(drawn)], { last });
		expect(await stop()).toEqual({ words: null, isLeft: true, after: 1 });
		expect(written).toEqual([ESC]);
	}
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
