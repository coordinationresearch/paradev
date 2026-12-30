import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import {
	createRelayedCallLog,
	guardRelayedCalls,
	noteRelayedTerminalCreate,
} from ".";

const HOME = "home-mac";
const OTHER_HOME = "other-home-mac";
const RENTED = "rented-mac";
const HOSTS = JSON.stringify({
	Home: { host_id: HOME },
	Other: { host_id: OTHER_HOME, rented: false },
	Rented: { host_id: RENTED, rented: true },
});
const relayedFrom = (machine: string) => ({
	"x-superset-relayed": "1",
	"x-superset-user-id": "user-1",
	"x-superset-client-machine-id": machine,
	authorization: "Bearer secret-token",
});

describe("guardRelayedCalls", () => {
	let dir: string;
	let hostsPath: string;
	let logPath: string;
	let log: ReturnType<typeof createRelayedCallLog>;

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "fleet-relayed-calls-"));
		hostsPath = join(dir, "hosts.json");
		logPath = join(dir, "logs", "relayed-calls.jsonl");
		log = createRelayedCallLog(logPath);
		writeFileSync(hostsPath, HOSTS);
	});
	afterEach(async () => {
		await log.settled();
		rmSync(dir, { recursive: true, force: true });
	});

	function host(hostId = HOME) {
		const app = new Hono();
		app.use("*", guardRelayedCalls({ hostsPath, log, hostId }));
		app.all("/terminal/*", async (c) => {
			await Promise.resolve();
			noteRelayedTerminalCreate();
			return c.text("ok");
		});
		app.all("*", (c) => c.text("ok"));
		return app;
	}
	const lines = async () => {
		await log.settled();
		return existsSync(logPath)
			? readFileSync(logPath, "utf8")
					.trim()
					.split("\n")
					.map((line) => JSON.parse(line))
			: [];
	};

	test("a refused call is logged with exactly the agreed fields, and no token", async () => {
		const response = await host().request(
			"/trpc/workspace.list,terminal.createSession?batch=1&token=secret-token",
			{ method: "POST", headers: relayedFrom(RENTED) },
		);
		expect(response.status).toBe(403);
		expect(await lines()).toEqual([
			{
				ts: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
				user: "user-1",
				machine: RENTED,
				route: "/trpc/workspace.list,terminal.createSession",
				outcome: "refused",
				terminal: true,
			},
		]);
		expect(readFileSync(logPath, "utf8")).not.toContain("secret-token");
	});

	test("a refused call that asks for no terminal says so", async () => {
		await host().request("/trpc/workspace.list", {
			headers: relayedFrom(RENTED),
		});
		expect(await lines()).toMatchObject([
			{ outcome: "refused", terminal: false },
		]);
	});

	test("a relayed WebSocket is refused by the machine id in its query", async () => {
		const response = await host().request(
			`/terminal/t-1?create=1&relayed=1&clientMachineId=${RENTED}&token=secret-token`,
		);
		expect(response.status).toBe(403);
		expect(await lines()).toMatchObject([
			{
				user: "unknown",
				machine: RENTED,
				route: "/terminal/t-1",
				outcome: "refused",
				terminal: true,
			},
		]);
	});

	test("a home Mac's relayed call passes, and only its terminal is logged", async () => {
		const app = host();
		const headers = relayedFrom(OTHER_HOME);
		expect(
			(await app.request("/trpc/workspace.list", { headers })).status,
		).toBe(200);
		expect(await lines()).toEqual([]);
		await app.request("/terminal/sessions", { method: "POST", headers });
		expect(await lines()).toMatchObject([
			{ machine: OTHER_HOME, outcome: "allowed", terminal: true },
		]);
	});

	test("a relayed call that names no machine passes and logs null", async () => {
		await host().request("/terminal/t-1?create=1&relayed=1");
		expect(await lines()).toMatchObject([
			{ machine: null, outcome: "allowed" },
		]);
	});

	test("a local call is untouched, whatever machine it names", async () => {
		const response = await host().request("/terminal/sessions", {
			method: "POST",
			headers: { "x-superset-client-machine-id": RENTED },
		});
		expect(response.status).toBe(200);
		expect(await lines()).toEqual([]);
	});

	test("the rented Mac's own host refuses nothing", async () => {
		const response = await host(RENTED).request("/trpc/workspace.list", {
			headers: relayedFrom(RENTED),
		});
		expect(response.status).toBe(200);
	});

	test("a missing Mac list refuses nothing and warns once, and a new list is read", async () => {
		rmSync(hostsPath);
		const warn = spyOn(console, "warn").mockImplementation(() => {});
		try {
			const app = host();
			const call = async () =>
				(
					await app.request("/trpc/workspace.list", {
						headers: relayedFrom(RENTED),
					})
				).status;
			expect([await call(), await call()]).toEqual([200, 200]);
			expect(warn).toHaveBeenCalledTimes(1);
			expect(warn.mock.calls[0]?.[0]).toContain("unknown");
			writeFileSync(hostsPath, HOSTS);
			expect(await call()).toBe(403);
			writeFileSync(hostsPath, "{");
			expect(await call()).toBe(403);
			writeFileSync(hostsPath, "{}");
			expect(await call()).toBe(200);
		} finally {
			warn.mockRestore();
		}
	});

	test("a log that can't be written never blocks a call", async () => {
		writeFileSync(join(dir, "logs"), "a file where the folder goes");
		const warn = spyOn(console, "warn").mockImplementation(() => {});
		try {
			const app = host();
			const call = (machine: string) =>
				app.request("/terminal/sessions", {
					method: "POST",
					headers: relayedFrom(machine),
				});
			expect((await call(OTHER_HOME)).status).toBe(200);
			expect((await call(RENTED)).status).toBe(403);
			await log.settled();
			expect(warn).toHaveBeenCalledTimes(1);
		} finally {
			warn.mockRestore();
		}
	});
});
