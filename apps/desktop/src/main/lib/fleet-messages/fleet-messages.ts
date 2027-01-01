import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { getHostId } from "@superset/shared/host-info";
import { z } from "zod";
import { readFleetHosts } from "../fleet-hosts/fleet-hosts";
import {
	findInLines,
	type MessageHit,
	type MessageLine,
	searchableWords,
	toFormerNames,
	toLines,
} from "./find-messages";

export type { MessageHit } from "./find-messages";

const run = promisify(execFile);
/** From the home folder, where ssh's remote shell starts. */
const HOOK = ".claude/hooks/session-stage.py";
/** Text this old is read again at the next search, as the launcher does. */
const FRESH_MS = 120_000;
const RETRY_MS = 30_000;
const TIMEOUT_MS = 25_000;
const MOST_BYTES = 32 * 1024 * 1024;

const listing = z.object({
	rows: z.record(z.string(), z.string()),
	said: z.record(z.string(), z.string()).catch({}),
	/** A hook from before 2026-12-29 lists none. */
	names: z.record(z.string(), z.string()).catch({}),
});

/** A workspace to search, and the Mac it lives on. */
export interface SearchedWorkspace {
	id: string;
	hostId: string;
}

export interface MessageSearch {
	hits: MessageHit[];
	/** A Mac is being read for the first time, so a later search may find more. */
	reading: boolean;
	/** Names of the Macs whose last read failed. */
	failed: string[];
}

/** The hook's `prompts` command here, or over ssh for another Mac. */
export function promptsCommand(ssh: string | null): [string, string[]] {
	if (ssh === null) {
		return ["/usr/bin/python3", [join(homedir(), HOOK), "prompts"]];
	}
	return [
		"/usr/bin/ssh",
		[
			"-o",
			"BatchMode=yes",
			"-o",
			"ConnectTimeout=5",
			"--",
			ssh,
			`/usr/bin/python3 ${HOOK} prompts`,
		],
	];
}

/** Each workspace's former names, then its messages, the user's own first. */
export function parseListing(output: string): Map<string, MessageLine[]> {
	const { rows, said, names } = listing.parse(JSON.parse(output));
	const messages = new Map<string, MessageLine[]>();
	const ids = [rows, said, names].flatMap(Object.keys);
	for (const id of new Set(ids)) {
		messages.set(id, [
			...toFormerNames(names[id] ?? ""),
			...toLines(rows[id] ?? "", true),
			...toLines(said[id] ?? "", false),
		]);
	}
	return messages;
}

interface Source {
	hostId: string;
	name: string;
	ssh: string | null;
}

async function listSources(): Promise<Source[]> {
	const here = getHostId();
	const hosts = await readFleetHosts();
	const sources: Source[] = [
		{ hostId: here, name: hosts[here]?.name ?? "This Mac", ssh: null },
	];
	for (const [hostId, { name, ssh }] of Object.entries(hosts)) {
		if (hostId !== here && ssh) sources.push({ hostId, name, ssh });
	}
	return sources;
}

async function readSource({ ssh }: Source): Promise<string> {
	const [command, args] = promptsCommand(ssh);
	const { stdout } = await run(command, args, {
		timeout: TIMEOUT_MS,
		maxBuffer: MOST_BYTES,
	});
	return stdout;
}

/**
 * What the user and the agents said in each Mac's workspaces, and what those were called before, from Fleet's
 * stage hook. It stays in memory: it's the user's own words.
 */
export class FleetMessages {
	private read = new Map<
		string,
		{ at: number; messages: Map<string, MessageLine[]> }
	>();
	private failedAt = new Map<string, number>();
	private going = new Set<string>();

	constructor(
		private readonly sources: () => Promise<Source[]> = listSources,
		private readonly load: (source: Source) => Promise<string> = readSource,
		private readonly now: () => number = Date.now,
	) {}

	private async refresh(source: Source): Promise<void> {
		const { hostId } = source;
		const at = this.now();
		this.going.add(hostId);
		try {
			const messages = parseListing(await this.load(source));
			this.read.set(hostId, { at, messages });
			this.failedAt.delete(hostId);
		} catch {
			this.failedAt.set(hostId, this.now());
		} finally {
			this.going.delete(hostId);
		}
	}

	private isDue(hostId: string): boolean {
		if (this.going.has(hostId)) return false;
		const now = this.now();
		const failedAt = this.failedAt.get(hostId);
		if (failedAt !== undefined) return now - failedAt >= RETRY_MS;
		const read = this.read.get(hostId);
		return !read || now - read.at >= FRESH_MS;
	}

	/**
	 * Answers for the given workspaces from what has been read, and starts the
	 * reads that are due. A workspace is looked up on its own Mac alone, since
	 * another can keep an old copy.
	 */
	async search(
		query: string,
		workspaces: SearchedWorkspace[],
	): Promise<MessageSearch> {
		const wanted = new Set(workspaces.map(({ hostId }) => hostId));
		const sources = (await this.sources()).filter(({ hostId }) =>
			wanted.has(hostId),
		);
		for (const source of sources) {
			if (this.isDue(source.hostId)) void this.refresh(source);
		}
		const words = searchableWords(query);
		// Not every Mac read so far: Fleet's list can drop one while the app runs.
		const listed = new Set(sources.map(({ hostId }) => hostId));
		const hits: MessageHit[] = [];
		for (const { id, hostId } of words.length > 0 ? workspaces : []) {
			if (!listed.has(hostId)) continue;
			const lines = this.read.get(hostId)?.messages.get(id);
			const hit = lines && findInLines(lines, words);
			if (hit) hits.push({ workspaceId: id, ...hit });
		}
		return {
			hits,
			reading: sources.some(
				({ hostId }) => this.going.has(hostId) && !this.read.has(hostId),
			),
			failed: sources
				.filter(({ hostId }) => this.failedAt.has(hostId))
				.map(({ name }) => name),
		};
	}
}

export const fleetMessages = new FleetMessages();
