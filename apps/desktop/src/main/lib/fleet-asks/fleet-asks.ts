import { EventEmitter } from "node:events";
import { type FSWatcher, readFileSync, statSync, watch } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

/** Fleet's launcher keeps its board here, only on the Mac that runs it. */
export const FLEET_ASKS_DIR = join(homedir(), ".local/state/suggested-answers");
const POLL_MS = 5_000;
/** An older board may list questions that were answered since. */
const FRESH_MS = 5 * 60_000;
/** A hundred long questions are a tenth of this. */
const MAX_BYTES = 1024 * 1024;

const suggestions = z
	.object({
		/** The launcher's id for the answers drawn up together. */
		set: z.string().min(1),
		items: z
			.array(
				z.object({
					/** Its place, which is also its key. */
					n: z.int().min(1).max(3),
					text: z.string().refine((text) => text.trim() !== ""),
					/** One press may send it. Otherwise it only opens for editing. */
					sends: z.boolean(),
				}),
			)
			.min(1),
	})
	.refine(({ items }) => new Set(items.map(({ n }) => n)).size === items.length)
	.transform(({ set, items }) => ({
		set,
		items: items.toSorted((a, b) => a.n - b.n),
	}));
/** Up to three answers Fleet suggests to one question. */
export type FleetSuggestions = z.infer<typeof suggestions>;
export type FleetSuggestion = FleetSuggestions["items"][number];

const boardFile = z.object({
	v: z.literal(1),
	/** When the launcher read the questions, in seconds. */
	at: z.number(),
	asks: z.array(
		z.object({
			hostId: z.string(),
			workspace: z.string(),
			terminal: z.string(),
			id: z.string(),
			hash: z.string(),
			ask: z.string(),
			recommendation: z.string(),
			/** When Fleet began the scan that found it, in seconds. Without it only the launcher may send an answer. */
			readAt: z.number().optional().catch(undefined),
			/** When Fleet read its screen, in seconds. */
			seenAt: z.number().optional().catch(undefined),
			// Ones in another shape are left out, and the question stays.
			suggestions: suggestions.optional().catch(undefined),
		}),
	),
});
type Board = z.infer<typeof boardFile>;

/** An open question whose recommendation Take can send. */
export type FleetAsk = Board["asks"][number];

/** Null when there is no board, undefined when it can't be read. */
function readBoard(dir: string): Board | null | undefined {
	const file = join(dir, "board.json");
	try {
		if (statSync(file).size > MAX_BYTES) return undefined;
		return boardFile.parse(JSON.parse(readFileSync(file, "utf8")));
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === "ENOENT"
			? null
			: undefined;
	}
}

/** The questions Take can answer; emits `asks` when they change or grow old. */
export class FleetAskBoard extends EventEmitter {
	private board: Board | null = null;
	private asks: FleetAsk[] = [];
	private watcher: FSWatcher | null = null;
	private timer: NodeJS.Timeout | null = null;

	// The variable is for checks against a board written by hand.
	constructor(
		private readonly dir = process.env.FLEET_ASKS_DIR || FLEET_ASKS_DIR,
		private readonly now = Date.now,
	) {
		super();
	}

	current(): FleetAsk[] {
		if (!this.timer) {
			this.timer = setInterval(() => this.scan(), POLL_MS);
			this.timer.unref();
		}
		this.scan();
		return this.asks;
	}

	scan(): void {
		this.follow();
		const board = readBoard(this.dir);
		// A damaged board keeps the last good one until that grows old.
		if (board !== undefined) this.board = board;
		const isFresh =
			this.board !== null &&
			Math.abs(this.now() - this.board.at * 1000) <= FRESH_MS;
		const asks = isFresh
			? (this.board?.asks ?? []).filter((ask) => ask.recommendation.trim())
			: [];
		if (JSON.stringify(asks) === JSON.stringify(this.asks)) return;
		this.asks = asks;
		this.emit("asks", asks);
	}

	stop(): void {
		if (this.timer) clearInterval(this.timer);
		this.timer = null;
		this.unfollow();
	}

	private follow(): void {
		if (this.watcher || !this.timer) return;
		try {
			this.watcher = watch(this.dir, () => this.scan());
			this.watcher.on("error", () => this.unfollow());
		} catch {
			// No folder yet: the poll tries again.
		}
	}

	private unfollow(): void {
		this.watcher?.close();
		this.watcher = null;
	}
}

export const fleetAskBoard = new FleetAskBoard();
