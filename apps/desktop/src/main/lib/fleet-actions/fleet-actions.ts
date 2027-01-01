import { EventEmitter } from "node:events";
import { type FSWatcher, readFileSync, watch } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { type FleetWords, readWords } from "./fleet-words";

/** Fleet's launcher keeps its board here, only on the Mac that runs it. */
export const FLEET_ACTIONS_DIR = join(
	homedir(),
	".local/state/prepared-actions",
);
const POLL_MS = 5_000;

const boardFile = z.object({
	v: z.literal(1),
	entries: z.array(
		z.object({
			key: z.object({ host: z.string(), ws: z.string() }),
			// A cleared action keeps its entry with no record.
			entry: z.object({ record: z.unknown().optional() }),
		}),
	),
	/**
	 * The item ⌃⌥O opens in each `host|ws`. It opens nothing in a workspace
	 * without one. An older launcher writes no `next` at all.
	 */
	next: z.record(z.string(), z.unknown()).optional().catch(undefined),
	/** What the launcher opened, and the steps it showed, as `host|ws|id`. */
	opened: z.array(z.string()).catch([]),
	shown: z.array(z.string()).catch([]),
});
/** What the launcher needs to open one. It skips an item without all of it. */
const boardRecord = z.object({
	id: z.string().min(1),
	ws: z.string().min(1),
	kind: z.string(),
	label: z.string(),
	at: z.number(),
	asked_at: z.number().optional().catch(undefined),
	cleared: z.undefined().optional(),
	terminal: z.string().optional().catch(undefined),
	state: z.string().optional().catch(undefined),
	opened_at: z.number().nullish().catch(undefined),
	/** Another workspace asked for it, so it belongs to no terminal here. */
	elsewhere: z.boolean().optional().catch(undefined),
	/** The Draft in the app whose words the user's yes would send. */
	request: z.string().min(1).optional().catch(undefined),
});
const boardItem = boardRecord.extend({
	id: z.string().regex(/^\d+$/),
	args: z.record(z.string(), z.unknown()),
});
type BoardFile = z.infer<typeof boardFile>;
type BoardRecord = z.infer<typeof boardRecord>;

/** One thing prepared for a person to open. A workspace can have several. */
export interface FleetAction {
	hostId: string;
	workspaceId: string;
	id: string;
	label: string;
	/** What it opens, in `act`'s words: `page`, `url`, `step` and so on. */
	kind?: string;
	/** A message, so the launcher can show its words. */
	hasWords?: true;
	/** The terminal of the session that asked, when the record says. */
	terminal?: string;
	/** When that session last asked, in milliseconds. */
	askedAt?: number;
	/** The row names this one: the item that ⌃⌥O opens, or the last one it did. */
	isNext?: true;
	/** ⌃⌥O opens nothing in this workspace now. */
	isKeyless?: true;
	/** Its session cleared it, and the window keeps it only to say how the user's yes went. */
	isGone?: true;
	isOpened?: true;
	isDone?: true;
}

/**
 * A record from before the list is a list of one. The record's own fields count
 * for the item they repeat, also when its entry in the list is damaged.
 */
function readItems(record: unknown): BoardRecord[] {
	const top = boardRecord.safeParse(record).data;
	if (!top) return [];
	const { items, at: _, ...repeated } = record as Record<string, unknown>;
	if (!Array.isArray(items)) return [top];
	const found = new Map<string, BoardRecord>();
	for (const item of items) {
		const { data } = boardItem.safeParse(
			item?.id === top.id ? { ...item, ...repeated } : item,
		);
		if (data?.ws === top.ws && !found.has(data.id)) found.set(data.id, data);
	}
	return found.has(top.id) ? [...found.values()] : [top, ...found.values()];
}

function readEntry(
	{ key, entry }: BoardFile["entries"][number],
	{ next, opened, shown }: BoardFile,
): FleetAction[] {
	const place = `${key.host}|${key.ws}`;
	const items = readItems(entry.record);
	const isKeyless =
		next !== undefined &&
		!items.some(({ id, state }) => id === next[place] && state !== "done");
	return items.map((item) => {
		const id = `${place}|${item.id}`;
		const isOpened =
			typeof item.opened_at === "number" ||
			item.state === "opened" ||
			opened.includes(id) ||
			shown.includes(id);
		const terminal = item.elsewhere ? undefined : item.terminal;
		return {
			hostId: key.host,
			workspaceId: key.ws,
			id: item.id,
			label: item.label,
			kind: item.kind,
			hasWords:
				(item.kind === "peer" && item.request !== undefined) || undefined,
			terminal,
			askedAt:
				terminal === undefined
					? undefined
					: Math.max(item.at, item.asked_at ?? 0) * 1000,
			isNext: next?.[place] === item.id || undefined,
			isKeyless: isKeyless || undefined,
			isOpened: isOpened || undefined,
			isDone: item.state === "done" || undefined,
		};
	});
}

/** Null when the board can't be read; none when there is no board. */
function readBoard(dir: string): FleetAction[] | null {
	let text: string;
	try {
		text = readFileSync(join(dir, "board.json"), "utf8");
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === "ENOENT" ? [] : null;
	}
	try {
		const board = boardFile.parse(JSON.parse(text));
		return board.entries.flatMap((entry) => readEntry(entry, board));
	} catch {
		return null;
	}
}

/**
 * The prepared actions, each workspace's next one first, and the words that one
 * of them would send. Emits `actions` and `words` when they change.
 */
export class FleetActionBoard extends EventEmitter {
	private actions: FleetAction[] = [];
	private words: FleetWords | null = null;
	private watcher: FSWatcher | null = null;
	private timer: NodeJS.Timeout | null = null;

	// The variable is for checks against a board written by hand.
	constructor(
		private readonly dir = process.env.FLEET_ACTIONS_DIR || FLEET_ACTIONS_DIR,
		private readonly now = Date.now,
	) {
		super();
	}

	current(): FleetAction[] {
		this.follow();
		this.scan();
		return this.actions;
	}

	currentWords(): FleetWords | null {
		this.follow();
		this.scan();
		return this.words;
	}

	private follow(): void {
		if (this.timer) return;
		try {
			this.watcher = watch(this.dir, () => this.scan());
			this.watcher.on("error", () => this.watcher?.close());
		} catch {
			// No folder yet: the poll covers it.
		}
		this.timer = setInterval(() => this.scan(), POLL_MS);
		this.timer.unref();
	}

	scan(): void {
		this.scanActions();
		const words = readWords(this.dir, this.now());
		if (JSON.stringify(words) === JSON.stringify(this.words)) return;
		this.words = words;
		this.emit("words", words);
	}

	private scanActions(): void {
		const actions = readBoard(this.dir);
		if (!actions || JSON.stringify(actions) === JSON.stringify(this.actions)) {
			return;
		}
		this.actions = actions;
		this.emit("actions", actions);
	}

	stop(): void {
		this.watcher?.close();
		if (this.timer) clearInterval(this.timer);
		this.watcher = null;
		this.timer = null;
	}
}

export const fleetActionBoard = new FleetActionBoard();
