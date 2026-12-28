import { describe, expect, mock, test } from "bun:test";

// Fleet: every useHostProjects caller shares one copy of a host's snapshot.
const store = new Map<string, unknown>();
let reads = 0;
mock.module("idb-keyval", () => ({
	get: async (key: string) => {
		reads++;
		// IndexedDB hands back a fresh structured clone on every read.
		return structuredClone(store.get(key));
	},
	set: async (key: string, value: unknown) => {
		store.set(key, structuredClone(value));
	},
	del: async (key: string) => {
		store.delete(key);
	},
}));

const {
	clearHostProjectsSnapshot,
	loadHostProjectsSnapshot,
	normalizeHostProjectRow,
	sameHostProjects,
	saveHostProjectsSnapshot,
} = await import("./useHostProjects.utils");

const row = normalizeHostProjectRow({
	id: "p1",
	repoPath: "/r/p1",
	icon: `data:image/png;base64,${"A".repeat(1000)}`,
});

describe("host project snapshots", () => {
	test("callers share one read and one copy per host", async () => {
		store.set("host-projects:v1:org:m1", [row]);
		reads = 0;
		const [a, b] = await Promise.all([
			loadHostProjectsSnapshot("org", "m1"),
			loadHostProjectsSnapshot("org", "m1"),
		]);
		const c = await loadHostProjectsSnapshot("org", "m1");
		expect(reads).toBe(1);
		expect(a).toBe(b);
		expect(c).toBe(a);
		expect(a?.[0]?.icon).toBe(row.icon);
	});

	test("a save becomes what the next load returns", async () => {
		const live = [{ ...row, name: "renamed" }];
		saveHostProjectsSnapshot("org", "m2", live);
		expect(await loadHostProjectsSnapshot("org", "m2")).toBe(live);
	});

	test("a clear drops the shared copy", async () => {
		saveHostProjectsSnapshot("org", "m3", [row]);
		clearHostProjectsSnapshot("org", "m3");
		await Promise.resolve();
		expect(await loadHostProjectsSnapshot("org", "m3")).toBeUndefined();
	});

	test("no organization reads nothing", async () => {
		reads = 0;
		expect(await loadHostProjectsSnapshot("", "m1")).toBeUndefined();
		expect(reads).toBe(0);
	});
});

describe("the shared project value", () => {
	const target = {
		machineId: "m1",
		organizationId: "org",
		hostUrl: "http://h",
		isLocal: true,
	};
	const rows = [row];
	const value = (
		overrides: Partial<{ rows: typeof rows; ready: boolean }>,
	) => ({
		projects: [],
		isReady: overrides.ready ?? true,
		hostResults: [
			{ target: { ...target }, rows: overrides.rows ?? rows, reachable: true },
		],
	});

	test("rebuilt targets over the same rows count as the same", () => {
		expect(sameHostProjects(value({}), value({}))).toBe(true);
	});

	test("new rows or readiness count as a change", () => {
		expect(sameHostProjects(value({}), value({ rows: [row] }))).toBe(false);
		expect(sameHostProjects(value({}), value({ ready: false }))).toBe(false);
	});
});
