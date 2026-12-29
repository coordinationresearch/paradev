import { describe, expect, test } from "bun:test";
import {
	AdoptedHostWatch,
	type AdoptedHostWatchDeps,
	IDENTIFY_EVERY_CHECKS,
	isSameHost,
	judgeAdoptedHost,
	mayReapHost,
	type WatchedHost,
} from "./adopted-host-watch";

const adopted = (pid = 100): WatchedHost => ({
	pid,
	port: 48035,
	secret: "s",
	status: "running",
	owned: false,
	spawnedAt: 7,
});
const held = (pid = 100) => ({ pid, startedAt: 7 });

describe("judgeAdoptedHost", () => {
	test("keeps an adopted host whose pid lives and still holds the manifest", () => {
		expect(judgeAdoptedHost(adopted(), held(), true)).toEqual({
			kind: "keep",
		});
	});

	test("loses an adopted host whose pid exited", () => {
		const verdict = judgeAdoptedHost(adopted(), held(), false);
		expect(verdict.kind).toBe("lost");
	});

	test("loses an adopted host whose pid exited even with no manifest left", () => {
		expect(judgeAdoptedHost(adopted(), null, false).kind).toBe("lost");
	});

	test("loses an adopted host when another pid took the manifest", () => {
		const verdict = judgeAdoptedHost(adopted(), held(200), true);
		expect(verdict).toEqual({
			kind: "lost",
			reason: "adopted host pid 100 was replaced by pid 200",
		});
	});

	test("loses an adopted host when a new host wrote the manifest under the same pid", () => {
		const verdict = judgeAdoptedHost(
			adopted(),
			{ pid: 100, startedAt: 8 },
			true,
		);
		expect(verdict.kind).toBe("lost");
	});

	test("asks who the pid is when it lives but its manifest is gone", () => {
		expect(judgeAdoptedHost(adopted(), null, true)).toEqual({
			kind: "identify",
		});
	});

	test("never judges a host this app spawned: its exit handler does", () => {
		const own = { ...adopted(), owned: true };
		expect(judgeAdoptedHost(own, null, false)).toEqual({ kind: "keep" });
		expect(judgeAdoptedHost(own, held(200), true)).toEqual({ kind: "keep" });
	});

	test("never judges a host that is still starting", () => {
		const starting = { ...adopted(), status: "starting" };
		expect(judgeAdoptedHost(starting, null, false)).toEqual({ kind: "keep" });
	});
});

function makeWatch(overrides: Partial<AdoptedHostWatchDeps> = {}) {
	const hosts = new Map<string, WatchedHost>([["org", adopted()]]);
	const lost: Array<{ id: string; reason: string }> = [];
	const deps: AdoptedHostWatchDeps = {
		hosts: () => hosts.entries(),
		readManifest: () => held(),
		isAlive: () => true,
		identify: async () => ({ elapsedMs: 0, command: "host-service.js" }),
		scriptName: "host-service.js",
		now: () => 7,
		onLost: (id, _host, reason) => {
			lost.push({ id, reason });
			hosts.delete(id);
		},
		...overrides,
	};
	return { watch: new AdoptedHostWatch(deps), hosts, lost };
}

describe("mayReapHost", () => {
	test("upstream's single app reaps as before", () => {
		expect(mayReapHost({ sharedHost: false, ppid: 555, ownPid: 9 })).toBe(true);
	});

	test("a shared host whose app is gone (parent launchd) may be reaped", () => {
		expect(mayReapHost({ sharedHost: true, ppid: 1, ownPid: 9 })).toBe(true);
	});

	test("a shared host this app spawned may be reaped", () => {
		expect(mayReapHost({ sharedHost: true, ppid: 9, ownPid: 9 })).toBe(true);
	});

	test("a shared host the official app still runs is never reaped", () => {
		expect(mayReapHost({ sharedHost: true, ppid: 555, ownPid: 9 })).toBe(false);
		expect(mayReapHost({ sharedHost: true, ppid: undefined, ownPid: 9 })).toBe(
			false,
		);
	});
});

describe("isSameHost", () => {
	const NOW = 1_000_000_000;
	const host = { ...adopted(), spawnedAt: NOW - 3_600_000 };
	const started = (
		at: number,
		command = "Superset .../dist/main/host-service.js",
	) => ({
		elapsedMs: NOW - at,
		command,
	});

	test("the host-service that wrote the manifest, started a little before it", () => {
		expect(
			isSameHost(host, started(host.spawnedAt - 5_000), "host-service.js", NOW),
		).toBe(true);
	});

	test("a process started after the manifest is a reused pid", () => {
		expect(isSameHost(host, started(NOW - 1_000), "host-service.js", NOW)).toBe(
			false,
		);
	});

	test("a process that isn't a host-service is a reused pid", () => {
		expect(
			isSameHost(
				host,
				started(host.spawnedAt, "/bin/zsh -l"),
				"host-service.js",
				NOW,
			),
		).toBe(false);
	});

	test("ps that can't tell counts as the same host", () => {
		expect(isSameHost(host, null, "host-service.js", NOW)).toBe(true);
	});
});

describe("AdoptedHostWatch", () => {
	test("reports nothing while the adopted host lives", async () => {
		const { watch, lost } = makeWatch();
		await watch.check();
		expect(lost).toEqual([]);
	});

	test("reports a dead adopted host once", async () => {
		const { watch, lost } = makeWatch({ isAlive: () => false });
		await watch.check();
		await watch.check();
		expect(lost).toEqual([
			{ id: "org", reason: "adopted host pid 100 exited" },
		]);
	});

	test("keeps a live host with no manifest while it is still the host-service", async () => {
		const { watch, lost } = makeWatch({ readManifest: () => null });
		await watch.check();
		await watch.check();
		expect(lost).toEqual([]);
	});

	test("reports a host with no manifest whose pid is now another process", async () => {
		const { watch, lost } = makeWatch({
			readManifest: () => null,
			identify: async () => ({ elapsedMs: 0, command: "/bin/zsh -l" }),
		});
		await watch.check();
		expect(lost).toEqual([
			{ id: "org", reason: "adopted host pid 100 is now another process" },
		]);
	});

	test("checks who a host's pid is once a minute even while its manifest matches", async () => {
		let asked = 0;
		const { watch } = makeWatch({
			identify: async () => {
				asked += 1;
				return { elapsedMs: 0, command: "host-service.js" };
			},
		});
		for (let i = 0; i < IDENTIFY_EVERY_CHECKS + 1; i++) await watch.check();
		expect(asked).toBe(2);
	});

	test("runs one check at a time while ps is slow", async () => {
		let release = () => {};
		let asked = 0;
		const { watch } = makeWatch({
			readManifest: () => null,
			identify: () => {
				asked += 1;
				return new Promise((resolve) => {
					release = () => resolve(null);
				});
			},
		});
		const first = watch.check();
		await watch.check();
		release();
		await first;
		expect(asked).toBe(1);
	});

	test("reads nothing for a host this app spawned", async () => {
		let reads = 0;
		const { watch, hosts } = makeWatch({
			readManifest: () => {
				reads += 1;
				return null;
			},
		});
		hosts.set("org", { ...adopted(), owned: true });
		await watch.check();
		expect(reads).toBe(0);
	});

	test("start arms one unref'd timer and stop clears it", () => {
		const timers: Array<{ ms: number; unrefed: boolean }> = [];
		let cleared = 0;
		const { watch } = makeWatch({
			setInterval: (_run, ms) => {
				const timer = { ms, unrefed: false, unref: () => {} };
				timer.unref = () => {
					timer.unrefed = true;
				};
				timers.push(timer);
				return timer;
			},
			clearInterval: () => {
				cleared += 1;
			},
		});
		watch.start();
		watch.start();
		expect(timers).toHaveLength(1);
		expect(timers[0]?.unrefed).toBe(true);
		watch.stop();
		watch.stop();
		expect(cleared).toBe(1);
	});
});
