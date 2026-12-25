import { EventEmitter } from "node:events";
import { type FSWatcher, readFileSync, watch } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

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
			entry: z.object({
				// A cleared action keeps its entry with no record.
				record: z.object({ id: z.string(), label: z.string() }).nullish(),
			}),
		}),
	),
});

/** What a session prepared for a person to open, one per workspace. */
export interface FleetAction {
	hostId: string;
	workspaceId: string;
	id: string;
	label: string;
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
		return boardFile
			.parse(JSON.parse(text))
			.entries.flatMap(({ key, entry: { record } }) =>
				record
					? [
							{
								hostId: key.host,
								workspaceId: key.ws,
								id: record.id,
								label: record.label,
							},
						]
					: [],
			);
	} catch {
		return null;
	}
}

/** The live prepared actions; emits `actions` when they change. */
export class FleetActionBoard extends EventEmitter {
	private actions: FleetAction[] = [];
	private watcher: FSWatcher | null = null;
	private timer: NodeJS.Timeout | null = null;

	// The variable is for checks against a board written by hand.
	constructor(
		private readonly dir = process.env.FLEET_ACTIONS_DIR || FLEET_ACTIONS_DIR,
	) {
		super();
	}

	current(): FleetAction[] {
		if (!this.timer) {
			try {
				this.watcher = watch(this.dir, () => this.scan());
				this.watcher.on("error", () => this.watcher?.close());
			} catch {
				// No folder yet: the poll covers it.
			}
			this.timer = setInterval(() => this.scan(), POLL_MS);
			this.timer.unref();
		}
		this.scan();
		return this.actions;
	}

	scan(): void {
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
