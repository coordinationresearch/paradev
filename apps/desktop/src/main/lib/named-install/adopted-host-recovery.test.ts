import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	mock,
	spyOn,
	test,
} from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import path from "node:path";
import log from "electron-log/main";
import { HostServiceCoordinator } from "../host-service-coordinator";

// Fleet: the coordinator notices an adopted host is gone and starts or adopts another, as it does at startup.

type Manifest = {
	pid: number;
	endpoint: string;
	authToken: string;
	startedAt: number;
	organizationId: string;
};

const manifest = (pid: number, port: number, token: string): Manifest => ({
	pid,
	endpoint: `http://127.0.0.1:${port}`,
	authToken: token,
	startedAt: 0,
	organizationId: "org-1",
});

interface Internals {
	instances: Map<
		string,
		{ pid: number; port: number; secret: string; owned: boolean }
	>;
	desiredOrganizationIds: Set<string>;
	respawns: Map<string, unknown>;
	spawn: (...args: unknown[]) => Promise<unknown>;
	scheduleRespawnTimer: (run: () => void, ms: number) => unknown;
	adoptedWatch: { check(): Promise<void> };
	inspectProcess: (pid: number) => Promise<unknown>;
}

let current: Manifest | null;
let manifestRoot = "";
let alive: Set<number>;
let logSpies: { mockRestore: () => void }[] = [];

beforeAll(() => {
	logSpies = [
		spyOn(log, "info").mockImplementation(() => {}),
		spyOn(log, "warn").mockImplementation(() => {}),
		spyOn(log, "error").mockImplementation(() => {}),
	];
});

afterAll(() => {
	for (const spy of logSpies) spy.mockRestore();
});

describe("an adopted host that goes away", () => {
	let coordinator: HostServiceCoordinator;
	let internals: Internals;
	let pending: Array<() => void>;
	let statuses: string[];
	let spawnMock: ReturnType<typeof mock>;

	async function flushRespawn(): Promise<void> {
		const run = pending.shift();
		if (!run) throw new Error("no respawn was scheduled");
		run();
		// The respawn reads config, takes the spawn lock on disk and adopts or spawns.
		for (let i = 0; i < 100 && !internals.instances.has("org-1"); i++) {
			await new Promise((resolve) => setTimeout(resolve, 5));
		}
	}

	beforeEach(async () => {
		manifestRoot = fs.mkdtempSync(path.join(os.tmpdir(), "adopted-host-"));
		current = manifest(4321, 48035, "official-secret");
		alive = new Set([4321]);
		coordinator = new HostServiceCoordinator({
			readManifest: () => current,
			removeManifest: () => {
				current = null;
			},
			isProcessAlive: (pid) => alive.has(pid),
			killProcess: () => {},
			manifestDir: (id) => path.join(manifestRoot, id),
			findFreePort: async () => 48035,
			openRotatingLogFd: () => -1,
			pollHealthCheck: async (_endpoint, _secret, _ms, _abort, pid) =>
				pid === undefined || alive.has(pid),
			getHostId: () => "host-1",
			showMessageBox: async () => ({ response: 0, checkboxChecked: false }),
		});
		internals = coordinator as unknown as Internals;
		// The stand-in hosts' pids are made up; ps would name whatever process has them.
		internals.inspectProcess = async (pid) =>
			alive.has(pid)
				? { elapsedMs: Date.now(), command: "host-service.js", ppid: 1 }
				: null;
		pending = [];
		internals.scheduleRespawnTimer = (run) => {
			pending.push(run);
			return { unref() {} };
		};
		spawnMock = mock(async () => {
			internals.instances.set("org-1", {
				pid: 9999,
				port: 48035,
				secret: "own-secret",
				owned: true,
				status: "running",
			} as never);
			return { port: 48035, secret: "own-secret", machineId: "host-1" };
		});
		internals.spawn = spawnMock;
		coordinator.setConfigProvider(async () => ({
			authToken: "token",
			cloudApiUrl: "https://api.example",
		}));
		internals.desiredOrganizationIds.add("org-1");
		statuses = [];
		coordinator.on("status-changed", (event) => statuses.push(event.status));
		await coordinator.start("org-1", {
			authToken: "token",
			cloudApiUrl: "https://api.example",
		});
		expect(internals.instances.get("org-1")?.owned).toBe(false);
		statuses = [];
	});

	afterEach(() => {
		coordinator.stopAll();
		fs.rmSync(manifestRoot, { recursive: true, force: true });
	});

	test("starts its own when the official app quits and takes its host with it", async () => {
		alive.delete(4321);
		current = null;

		await internals.adoptedWatch.check();

		expect(internals.instances.has("org-1")).toBe(false);
		expect(statuses).toEqual(["stopped"]);
		expect(coordinator.getConnection("org-1")).toBeNull();

		await flushRespawn();

		expect(spawnMock).toHaveBeenCalledTimes(1);
		expect(coordinator.getConnection("org-1")).toEqual({
			port: 48035,
			secret: "own-secret",
			machineId: "host-1",
		});
	});

	test("adopts the host a restarted official app started, with its new secret", async () => {
		alive.delete(4321);
		alive.add(5555);
		current = manifest(5555, 48035, "restarted-secret");

		await internals.adoptedWatch.check();
		await flushRespawn();

		expect(spawnMock).not.toHaveBeenCalled();
		expect(internals.instances.get("org-1")).toMatchObject({
			pid: 5555,
			secret: "restarted-secret",
			owned: false,
		});
		expect(statuses).toEqual(["stopped", "running"]);
	});

	test("leaves a live adopted host alone", async () => {
		await internals.adoptedWatch.check();

		expect(internals.instances.get("org-1")?.pid).toBe(4321);
		expect(pending).toHaveLength(0);
		expect(statuses).toEqual([]);
	});

	test("drops but does not restart a host for an organization no longer wanted", async () => {
		internals.desiredOrganizationIds.clear();
		alive.delete(4321);

		await internals.adoptedWatch.check();

		expect(internals.instances.has("org-1")).toBe(false);
		expect(pending).toHaveLength(0);
	});

	test("arms the watch when it adopts a host and stops it on quit", () => {
		const watch = internals.adoptedWatch as unknown as { running: boolean };
		expect(watch.running).toBe(true);
		coordinator.stopAll();
		expect(watch.running).toBe(false);
	});

	test("does nothing after quit stopped every host", async () => {
		coordinator.stopAll();
		alive.delete(4321);

		await internals.adoptedWatch.check();

		expect(pending).toHaveLength(0);
		expect(spawnMock).not.toHaveBeenCalled();
	});
});

test("a stop during the adopt probe never reaps the host it was probing", async () => {
	current = manifest(4321, 48035, "official-secret");
	current.startedAt = Date.now();
	alive = new Set([4321]);
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "adopted-host-"));
	const killed: number[] = [];
	let probes = 0;
	let coordinator: HostServiceCoordinator | null = null;
	coordinator = new HostServiceCoordinator({
		readManifest: () => current,
		removeManifest: () => {},
		isProcessAlive: (pid) => alive.has(pid),
		killProcess: (pid) => {
			killed.push(pid);
		},
		manifestDir: (id) => path.join(root, id),
		findFreePort: async () => 48035,
		openRotatingLogFd: () => -1,
		// The host is slow: the first probe misses, and quit lands during the second, taken under the spawn lock.
		pollHealthCheck: async () => {
			probes += 1;
			if (probes === 2) coordinator?.stopAll();
			return false;
		},
		getHostId: () => "host-1",
		showMessageBox: async () => ({ response: 0, checkboxChecked: false }),
	});
	const internals = coordinator as unknown as Internals;
	// Looks exactly like the manifest's host-service, so only the cancellation check stands between it and SIGKILL.
	internals.inspectProcess = async () => ({
		elapsedMs: 0,
		command: "Electron host-service.js",
	});
	internals.spawn = async () => {
		throw new Error("must not spawn after quit");
	};
	try {
		await expect(
			coordinator.start("org-1", {
				authToken: "token",
				cloudApiUrl: "https://api.example",
			}),
		).rejects.toThrow("cancelled");
		expect(probes).toBe(2);
		expect(killed).toEqual([]);
	} finally {
		coordinator.stopAll();
		fs.rmSync(root, { recursive: true, force: true });
	}
});
