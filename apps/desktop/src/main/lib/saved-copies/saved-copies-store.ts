import { createHash, randomUUID } from "node:crypto";
import {
	chmodSync,
	closeSync,
	existsSync,
	mkdirSync,
	openSync,
	readdirSync,
	readFileSync,
	readSync,
	renameSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
	SAVED_COPY_MAX_BYTES,
	type SavedTerminalCopy,
} from "shared/types/saved-copies";
import { z } from "zod";
import { savedCopyAgentSchema } from "./saved-copy-schema";

const VERSION = 1;
const MAX_TOTAL_BYTES = 50_000_000;
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_HEADER_BYTES = 4_096;
const SUFFIX = ".copy";

const headerSchema = z.object({
	v: z.literal(VERSION),
	terminalId: z.string(),
	hostId: z.string(),
	workspaceId: z.string(),
	currentAt: z.number(),
	cols: z.number().int().positive(),
	rows: z.number().int().positive(),
	anchor: z
		.object({ epoch: z.string(), seq: z.number().int().nonnegative() })
		.nullable(),
	proven: z.boolean(),
	agent: savedCopyAgentSchema,
	bytes: z.number().int().nonnegative(),
});
type Header = z.infer<typeof headerSchema>;

interface Kept {
	hostId: string;
	workspaceId: string;
	currentAt: number;
	/** The whole file. */
	size: number;
}

function parseHeader(line: string): Header | null {
	try {
		return headerSchema.safeParse(JSON.parse(line)).data ?? null;
	} catch {
		return null;
	}
}

/**
 * Fleet: one private file for each terminal, a line of JSON and then the
 * contents. The name is a hash, so an id can't choose a path. Everything here
 * is synchronous, so a removal can't be overtaken by a write that began first.
 */
export class SavedCopiesStore {
	private index: Map<string, Kept> | null = null;
	/** Terminals gone for good. A window that still shows one can't save it again. */
	private readonly removed = new Set<string>();
	/** By host id: two hosts can use one workspace id. */
	private readonly removedWorkspaces = new Map<string, Set<string>>();
	/** Each host's last list, by host id. */
	private readonly listed = new Map<string, ReadonlySet<string>>();
	/** Files that should be gone and could not be removed yet. */
	private readonly stuck = new Set<string>();
	/** A clear that hasn't finished. Its marker file carries it over a restart. */
	private clearing: boolean;

	constructor(
		private readonly options: {
			dir: string;
			remove?: (path: string) => void;
			now?: () => number;
			maxTotalBytes?: number;
			maxCopyBytes?: number;
			maxAgeMs?: number;
		},
	) {
		this.clearing = existsSync(this.marker);
	}

	read(terminalId: string): SavedTerminalCopy | null {
		const name = this.nameOf(terminalId);
		if (!this.files().has(name)) return null;
		try {
			const file = readFileSync(join(this.options.dir, name));
			const end = file.indexOf("\n");
			const header = parseHeader(file.toString("utf8", 0, Math.max(0, end)));
			const body = file.subarray(end + 1);
			if (header?.terminalId === terminalId && header.bytes === body.length) {
				const { v: _, bytes: __, ...copy } = header;
				if (this.now() - copy.currentAt <= this.maxAgeMs) {
					return { ...copy, buffer: body.toString("utf8") };
				}
			}
		} catch {}
		this.drop(name);
		return null;
	}

	/** False when nothing was kept. */
	write(copy: SavedTerminalCopy): boolean {
		const name = this.nameOf(copy.terminalId);
		if (
			this.removed.has(name) ||
			this.removedFrom(copy.hostId).has(copy.workspaceId)
		) {
			return true;
		}
		const files = this.files();
		if (this.clearing) return false;
		const currentAt = Math.min(copy.currentAt, this.now());
		// Another window saved the same terminal later.
		if ((files.get(name)?.currentAt ?? 0) > currentAt) return true;
		const body = Buffer.from(copy.buffer, "utf8");
		if (body.length > (this.options.maxCopyBytes ?? SAVED_COPY_MAX_BYTES)) {
			return false;
		}
		const { buffer: _, ...rest } = copy;
		const header: Header = {
			v: VERSION,
			...rest,
			currentAt,
			bytes: body.length,
		};
		const file = Buffer.concat([
			Buffer.from(`${JSON.stringify(header)}\n`, "utf8"),
			body,
		]);
		const draft = join(this.options.dir, `${randomUUID()}.draft`);
		try {
			this.makeDir();
			writeFileSync(draft, file, { mode: 0o600, flag: "wx" });
			chmodSync(draft, 0o600);
			renameSync(draft, join(this.options.dir, name));
			this.stuck.delete(name);
		} catch {
			this.unlink(draft);
			return false;
		}
		files.set(name, {
			hostId: copy.hostId,
			workspaceId: copy.workspaceId,
			currentAt,
			size: file.length,
		});
		this.prune();
		return true;
	}

	/** The terminal is gone, so nothing may save it again. */
	removeTerminal(terminalId: string): void {
		const name = this.nameOf(terminalId);
		this.removed.add(name);
		this.drop(name);
	}

	removeWorkspace(hostId: string, workspaceId: string): void {
		this.removedFrom(hostId).add(workspaceId);
		this.removeWhere(
			(kept) => kept.hostId === hostId && kept.workspaceId === workspaceId,
		);
	}

	/** The host answered with every workspace it still has. */
	keepOnly(hostId: string, workspaceIds: ReadonlySet<string>): void {
		const gone = new Set(this.listed.get(hostId));
		for (const kept of this.files().values()) {
			if (kept.hostId === hostId && kept.workspaceId !== "") {
				gone.add(kept.workspaceId);
			}
		}
		this.listed.set(hostId, workspaceIds);
		const removed = this.removedFrom(hostId);
		for (const id of workspaceIds) {
			gone.delete(id);
			removed.delete(id);
		}
		for (const id of gone) removed.add(id);
		this.removeWhere(
			(kept) => kept.hostId === hostId && gone.has(kept.workspaceId),
		);
	}

	/**
	 * What can't be removed now is never read, and goes at the next use, also
	 * after a restart: the marker is there before anything is removed.
	 */
	clear(): void {
		this.index = null;
		this.clearing = true;
		try {
			writeFileSync(this.marker, "", { mode: 0o600 });
		} catch {}
		try {
			chmodSync(this.options.dir, 0o700);
		} catch {}
		this.clearing = !(
			this.unlink(this.options.dir) && this.unlink(this.marker)
		);
	}

	/** Drops copies past the age limit, then the oldest over the size limit. */
	prune(): void {
		const files = this.files();
		for (const name of this.stuck) {
			if (this.unlink(join(this.options.dir, name))) this.stuck.delete(name);
		}
		const oldest = [...files].sort(([, a], [, b]) => a.currentAt - b.currentAt);
		let total = oldest.reduce((sum, [, kept]) => sum + kept.size, 0);
		for (const [name, kept] of oldest) {
			const old = this.now() - kept.currentAt > this.maxAgeMs;
			if (!old && total <= (this.options.maxTotalBytes ?? MAX_TOTAL_BYTES)) {
				break;
			}
			this.drop(name);
			total -= kept.size;
		}
	}

	private removeWhere(gone: (kept: Kept) => boolean): void {
		for (const [name, kept] of [...this.files()]) {
			if (gone(kept)) this.drop(name);
		}
	}

	private drop(name: string): void {
		if (!this.unlink(join(this.options.dir, name))) this.stuck.add(name);
		this.files().delete(name);
	}

	private files(): Map<string, Kept> {
		if (this.clearing) this.clear();
		if (this.clearing) return new Map();
		if (this.index) return this.index;
		this.index = new Map();
		let names: string[];
		try {
			names = readdirSync(this.options.dir);
			chmodSync(this.options.dir, 0o700);
		} catch {
			return this.index;
		}
		for (const name of names) {
			const kept = name.endsWith(SUFFIX) ? this.look(name) : null;
			if (kept) this.index.set(name, kept);
			else this.unlink(join(this.options.dir, name));
		}
		return this.index;
	}

	private look(name: string): Kept | null {
		const path = join(this.options.dir, name);
		let file: number | null = null;
		try {
			const start = Buffer.alloc(MAX_HEADER_BYTES);
			file = openSync(path, "r");
			const length = readSync(file, start, 0, start.length, 0);
			const end = start.indexOf("\n");
			const header = parseHeader(
				start.toString("utf8", 0, end < 0 ? length : end),
			);
			if (!header || this.nameOf(header.terminalId) !== name) return null;
			return {
				hostId: header.hostId,
				workspaceId: header.workspaceId,
				currentAt: header.currentAt,
				size: statSync(path).size,
			};
		} catch {
			return null;
		} finally {
			if (file !== null) closeSync(file);
		}
	}

	private unlink(path: string): boolean {
		try {
			if (this.options.remove) this.options.remove(path);
			else rmSync(path, { recursive: true, force: true });
			return true;
		} catch (error) {
			const { code } = error as NodeJS.ErrnoException;
			console.warn(`[saved-copies] could not remove a file: ${code}`);
			return false;
		}
	}

	private removedFrom(hostId: string): Set<string> {
		const removed = this.removedWorkspaces.get(hostId) ?? new Set();
		this.removedWorkspaces.set(hostId, removed);
		return removed;
	}

	private get marker(): string {
		return `${this.options.dir}.purge`;
	}

	private makeDir(): void {
		mkdirSync(this.options.dir, { recursive: true, mode: 0o700 });
		chmodSync(this.options.dir, 0o700);
	}

	private nameOf(terminalId: string): string {
		return `${createHash("sha256").update(terminalId).digest("hex")}${SUFFIX}`;
	}

	private now(): number {
		return this.options.now?.() ?? Date.now();
	}

	private get maxAgeMs(): number {
		return this.options.maxAgeMs ?? MAX_AGE_MS;
	}
}
