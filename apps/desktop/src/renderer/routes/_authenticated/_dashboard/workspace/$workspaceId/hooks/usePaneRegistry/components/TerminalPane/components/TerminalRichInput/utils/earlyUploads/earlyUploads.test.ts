import { expect, test } from "bun:test";
import type { PromptInputFile } from "@superset/ui/ai-elements/prompt-input";
import { EarlyUploads } from "./earlyUploads";

const file = (id: string): PromptInputFile => ({
	id,
	type: "file",
	url: `blob:${id}`,
	mediaType: "image/png",
	filename: `${id}.png`,
});
const settle = () => Bun.sleep(1);

/** A worktree whose uploads end when the test says so. */
function worktree() {
	const written = new Map<string, string>();
	const started: { id?: string; end: (error?: Error) => void }[] = [];
	return {
		written,
		started,
		ids: () => started.map(({ id }) => id),
		host: {
			upload: ({ id }: PromptInputFile) =>
				new Promise<string>((resolve, reject) => {
					const path = `${id}-${started.length}.png`;
					started.push({
						id,
						end: (error) => {
							if (error) return reject(error);
							written.set(path, `revision of ${path}`);
							resolve(path);
						},
					});
				}),
			revisionOf: async (path: string) => written.get(path) ?? null,
			remove: async (path: string, revision: string) => {
				if (written.get(path) === revision) written.delete(path);
			},
		},
	};
}

test("a file uploads once, when it is attached, and the send names that copy", async () => {
	const uploads = new EarlyUploads();
	const { host, started, ids } = worktree();
	uploads.sync([file("a")], host);
	uploads.sync([file("a")], host);
	uploads.sync([file("a"), file("b")], host);
	expect(ids()).toEqual(["a", "b"]);
	for (const { end } of started) end();
	await settle();
	expect(await uploads.paths([file("a"), file("b")], host)).toEqual([
		"a-0.png",
		"b-1.png",
	]);
	expect(ids()).toEqual(["a", "b"]);
});

test("the send waits for an upload that is still going", async () => {
	const uploads = new EarlyUploads();
	const { host, started, ids } = worktree();
	uploads.sync([file("a"), file("b")], host);
	started[1]?.end();
	let paths: string[] | undefined;
	const sent = uploads.paths([file("a"), file("b")], host).then((all) => {
		paths = all;
	});
	await settle();
	expect(paths).toBeUndefined();
	started[0]?.end();
	await sent;
	expect(paths).toEqual(["a-0.png", "b-1.png"]);
	expect(ids()).toEqual(["a", "b"]);
});

test("a file that failed waits for the send, which tries it once more", async () => {
	const uploads = new EarlyUploads();
	const { host, started, ids } = worktree();
	uploads.sync([file("a"), file("b")], host);
	started[0]?.end(new Error("network"));
	started[1]?.end();
	await settle();
	uploads.sync([file("a"), file("b")], host);
	expect(ids()).toEqual(["a", "b"]);

	const failed = uploads.paths([file("a"), file("b")], host);
	await settle();
	started[2]?.end(new Error("disk full"));
	await expect(failed).rejects.toThrow("disk full");
	expect(ids()).toEqual(["a", "b", "a"]);

	const sent = uploads.paths([file("a"), file("b")], host);
	await settle();
	started[3]?.end();
	expect(await sent).toEqual(["a-3.png", "b-1.png"]);
});

test("a copy that is gone or is another file by now uploads again", async () => {
	const uploads = new EarlyUploads();
	const { host, started, written } = worktree();
	uploads.sync([file("a"), file("b")], host);
	for (const { end } of started) end();
	await settle();
	written.delete("a-0.png");
	written.set("b-1.png", "someone else's");
	const sent = uploads.paths([file("a"), file("b")], host);
	await settle();
	started[2]?.end();
	started[3]?.end();
	expect(await sent).toEqual(["a-2.png", "b-3.png"]);
	expect(written.get("b-1.png")).toBe("someone else's");
});

test("a copy whose revision the host didn't say isn't uploaded twice or removed", async () => {
	const uploads = new EarlyUploads();
	const { host, started, written, ids } = worktree();
	let failures = 1;
	const flaky = {
		...host,
		revisionOf: async (path: string) => {
			if (failures-- > 0) throw new Error("network");
			return host.revisionOf(path);
		},
	};
	uploads.sync([file("a")], flaky);
	started[0]?.end();
	await settle();
	expect(await uploads.paths([file("a")], flaky)).toEqual(["a-0.png"]);
	failures = 1;
	expect(await uploads.paths([file("a")], flaky)).toEqual(["a-0.png"]);
	expect(ids()).toEqual(["a"]);

	failures = 1;
	uploads.sync([file("a"), file("b")], flaky);
	started[1]?.end();
	await settle();
	uploads.sync([file("a")], flaky);
	await settle();
	expect([...written.keys()]).toEqual(["a-0.png", "b-1.png"]);
});

test("a removed file's copy goes, also when its upload was still going", async () => {
	const uploads = new EarlyUploads();
	const { host, started, written } = worktree();
	uploads.sync([file("a"), file("b"), file("c")], host);
	started[0]?.end();
	started[2]?.end();
	await settle();
	uploads.sync([file("c")], host);
	started[1]?.end();
	await settle();
	expect([...written.keys()]).toEqual(["c-2.png"]);
});

test("a failed send keeps the uploads for the box, and never removes a copy a prompt may name", async () => {
	const uploads = new EarlyUploads();
	const { host, started, written, ids } = worktree();
	uploads.sync([file("a")], host);
	started[0]?.end();
	const failed = uploads.whileSending([file("a")], async () => {
		uploads.sync([], host);
		await uploads.paths([file("a")], host);
		throw new Error("not sent");
	});
	await expect(failed).rejects.toThrow("not sent");
	uploads.sync([file("a")], host);
	expect(await uploads.paths([file("a")], host)).toEqual(["a-0.png"]);
	expect(ids()).toEqual(["a"]);
	uploads.sync([], host);
	await settle();
	expect([...written.keys()]).toEqual(["a-0.png"]);
});
