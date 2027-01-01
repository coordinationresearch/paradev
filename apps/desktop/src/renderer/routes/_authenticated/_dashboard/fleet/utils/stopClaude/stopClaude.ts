import {
	claudeBox,
	foldsTo,
	sameWords,
	startsWith,
} from "@superset/shared/fleet-agent-terminal";
import type { HostServiceClient } from "renderer/lib/host-service-client";

interface Client {
	terminal: Pick<HostServiceClient["terminal"], "snapshot" | "writeInput">;
}

/** What Claude did with the user's message, which it hadn't answered yet. */
export interface StoppedClaude {
	/** The user's message, now out of Claude's box. Null while all of it is still there. */
	words: string | null;
	/** Claude's box still has some of it, or couldn't be read. */
	isLeft: boolean;
	/** The agent's last event then. A later one is another turn's. */
	after: number;
}

const ESC = "\x1b";
/** Ctrl+U clears one row of Claude's box, as drawn. */
const CLEAR_ROW = "\x15";
const LOOK_MS = 300;
const LOOKS = 8;
/**
 * How far the first look goes ahead of the Esc, which doesn't wait for it: by
 * then Claude could have ended that turn and begun a queued one. A look that
 * comes too late, or not at all, can't say the box was empty.
 */
const AHEAD_MS = 50;
const READ_MS = 5_000;

/**
 * Stops Claude. Stopped before it wrote anything, it puts the user's message back in
 * its own box, where the next one would be typed right behind it. That message
 * is cleared there and given back.
 *
 * Claude only does that with an empty box and nothing queued, so any other box
 * is left alone, and the user is told when the user's message is in it. A long message shows
 * only as "[Pasted text #1 +2 lines]", so it is the user's last one when Claude would
 * draw that one so.
 * The caller holds the terminal's keys, so nothing the user types there is cleared.
 */
export async function stopClaude({
	client,
	messages,
	last,
	isJustSent,
	lastEventAt,
	wait = (ms) => new Promise((done) => setTimeout(done, ms)),
	...target
}: {
	client: Client;
	workspaceId: string;
	terminalId: string;
	/** What the user sent last. */
	messages: readonly string[];
	/** The newest message, read now, when that is known: another turn may have begun. */
	last: () => Promise<string | undefined>;
	/** The chat sent the newest one moments ago, and a send leaves the box empty. */
	isJustSent: boolean;
	lastEventAt: () => number;
	wait?: (ms: number) => Promise<unknown>;
}): Promise<StoppedClaude | null> {
	const write = (data: string) =>
		client.terminal.writeInput.mutate({ ...target, data });
	const look = async () => {
		const screen = await client.terminal.snapshot
			.query(target, { signal: AbortSignal.timeout(READ_MS) })
			.catch(() => null);
		return screen && claudeBox(screen.text.split("\n"));
	};

	const before = look();
	await wait(AHEAD_MS);
	await write(ESC);
	const first = await before;
	if (first?.isQueue) return null;
	const wasEmpty = first ? first.text === "" : isJustSent;

	for (let looks = 0; looks < LOOKS; looks++) {
		await wait(LOOK_MS);
		const after = lastEventAt();
		const box = await look();
		if (!box?.text || box.isQueue || lastEventAt() !== after) continue;
		const words = box.isPaste
			? [await last()].find((said) => said && foldsTo(said, box.pasteBreaks))
			: messages.findLast((said) => sameWords(box.text, said));
		if (lastEventAt() !== after) continue;
		if (words === undefined)
			return box.isPaste && box.text !== first?.text
				? { words: null, isLeft: true, after }
				: null;
		// Another paste looks the same, so one that may have been there stays.
		return box.isPaste && !wasEmpty
			? { words: null, isLeft: true, after }
			: { ...(await clear(words, box.text, box.rows)), after };
	}
	return null;

	async function clear(words: string, drawn: string, rows: number) {
		let box: Awaited<ReturnType<typeof look>> = null;
		for (let looks = 0; looks < LOOKS; looks++) {
			await write(CLEAR_ROW.repeat(box?.rows ?? rows)).catch(() => null);
			await wait(LOOK_MS);
			box = await look();
			if (!box) continue;
			if (!box.text) return { words, isLeft: false };
			if (!startsWith(drawn, box.text)) break;
		}
		const isWhole = box !== null && sameWords(box.text, drawn);
		return { words: isWhole ? null : words, isLeft: true };
	}
}
