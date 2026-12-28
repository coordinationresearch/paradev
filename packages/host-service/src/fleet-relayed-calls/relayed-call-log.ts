import {
	appendFile,
	mkdir,
	open,
	rename,
	stat,
	unlink,
} from "node:fs/promises";
import { dirname } from "node:path";

const MAX_LOG_BYTES = 5 * 1024 * 1024;
const ROTATED_LOGS = 4;
/** A rotation is a few renames, so an older lock belongs to a process that died. */
const STALE_LOCK_MS = 30_000;

export interface RelayedCallLine {
	user: string;
	machine: string | null;
	route: string;
	outcome: "refused" | "allowed";
	terminal: boolean;
}

export interface RelayedCallLog {
	/** Queues the line and returns at once. A failed write only warns. */
	write(line: RelayedCallLine): void;
	/** Resolves when every line queued so far is written or has failed. */
	settled(): Promise<void>;
}

async function unlessCode<T>(
	code: string,
	work: Promise<T>,
): Promise<T | null> {
	try {
		return await work;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === code) return null;
		throw error;
	}
}

const isFull = async (path: string, maxBytes: number) =>
	((await unlessCode("ENOENT", stat(path)))?.size ?? 0) >= maxBytes;

/** Each organization's host service appends to the same file, so one process at a time rotates it. */
async function rotate(path: string, maxBytes: number): Promise<void> {
	if (!(await isFull(path, maxBytes))) return;
	const lockPath = `${path}.lock`;
	const lock = await unlessCode("EEXIST", open(lockPath, "wx", 0o600));
	if (!lock) {
		const held = await unlessCode("ENOENT", stat(lockPath));
		if (held && Date.now() - held.mtimeMs > STALE_LOCK_MS) {
			await unlessCode("ENOENT", unlink(lockPath));
		}
		return;
	}
	try {
		await lock.close();
		// Another process can have rotated between the first look and the lock.
		if (!(await isFull(path, maxBytes))) return;
		for (let n = ROTATED_LOGS - 1; n >= 1; n--) {
			await unlessCode("ENOENT", rename(`${path}.${n}`, `${path}.${n + 1}`));
		}
		await unlessCode("ENOENT", rename(path, `${path}.1`));
	} finally {
		await unlessCode("ENOENT", unlink(lockPath));
	}
}

export function createRelayedCallLog(
	path: string,
	maxBytes = MAX_LOG_BYTES,
): RelayedCallLog {
	let queue = Promise.resolve();
	let failing = false;

	async function append(text: string): Promise<void> {
		let problem: unknown;
		try {
			await mkdir(dirname(path), { recursive: true });
			await rotate(path, maxBytes);
		} catch (error) {
			problem = error;
		}
		try {
			await appendFile(path, text, { mode: 0o600 });
		} catch (error) {
			problem = error;
		}
		if (problem && !failing) {
			console.warn("[fleet] can't log relayed calls:", problem);
		}
		failing = problem !== undefined;
	}

	return {
		write({ user, machine, route, outcome, terminal }) {
			const ts = new Date().toISOString();
			const text = `${JSON.stringify({ ts, user, machine, route, outcome, terminal })}\n`;
			queue = queue.then(() => append(text));
		},
		settled: () => queue,
	};
}
