import { createHash, randomUUID } from "node:crypto";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import type { FleetPageChange } from "shared/types/fleet-pages";
import { z } from "zod";

const MAX_PAGES = 200;

const savedPages = z.array(
	z.tuple([z.string(), z.array(z.tuple([z.string(), z.string()]))]),
);

const sorted = (_key: string, value: unknown): unknown =>
	value && typeof value === "object" && !Array.isArray(value)
		? Object.fromEntries(
				Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
			)
		: value;

const digest = (json: string): string =>
	createHash("sha256")
		.update(JSON.stringify(JSON.parse(json), sorted))
		.digest("base64url")
		.slice(0, 22);

/**
 * What the user last sent from each page. The file outlives the app and holds only
 * digests, never a value.
 */
export class SentChoices {
	private pages: Map<string, Map<string, string>> | null = null;

	constructor(private readonly path: string | null) {}

	/** The page's values that differ from what the user last sent, and those gone since. */
	changes(
		page: string,
		values: readonly { key: string; json: string }[],
	): FleetPageChange[] {
		const sent = this.read().get(page);
		const keys = new Set(values.map(({ key }) => key));
		const removed = [...(sent?.keys() ?? [])].filter((key) => !keys.has(key));
		return [
			...values
				.filter(({ key, json }) => sent?.get(key) !== digest(json))
				.map(({ key, json }) => ({ key, json })),
			...removed.map((key) => ({ key, json: null })),
		];
	}

	note(page: string, changes: readonly FleetPageChange[]): void {
		const pages = this.read();
		const sent = pages.get(page) ?? new Map<string, string>();
		for (const { key, json } of changes) {
			if (json === null) sent.delete(key);
			else sent.set(key, digest(json));
		}
		pages.delete(page);
		pages.set(page, sent);
		for (const oldest of pages.keys()) {
			if (pages.size <= MAX_PAGES) break;
			pages.delete(oldest);
		}
		this.write(pages);
	}

	private read(): Map<string, Map<string, string>> {
		if (this.pages) return this.pages;
		let saved: z.infer<typeof savedPages> = [];
		try {
			if (this.path) {
				const json = JSON.parse(readFileSync(this.path, "utf8"));
				saved = savedPages.safeParse(json).data ?? [];
			}
		} catch {}
		this.pages = new Map(saved.map(([page, sent]) => [page, new Map(sent)]));
		return this.pages;
	}

	/** Unwritten, it only asks again after a restart. */
	private write(pages: Map<string, Map<string, string>>): void {
		if (!this.path) return;
		const temporary = `${this.path}.${randomUUID()}.tmp`;
		try {
			const saved = [...pages].map(([page, sent]) => [page, [...sent]]);
			writeFileSync(temporary, JSON.stringify(saved), { mode: 0o600 });
			renameSync(temporary, this.path);
		} catch {
			rmSync(temporary, { force: true });
		}
	}
}
