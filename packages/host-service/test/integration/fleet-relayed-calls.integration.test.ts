import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "@superset/pty-daemon";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import SuperJSON from "superjson";
import { createRelayedCallLog } from "../../src/fleet-relayed-calls";
import { disposeDaemonClient } from "../../src/terminal/daemon-client-singleton";
import {
	initTerminalBaseEnv,
	resetTerminalBaseEnvForTests,
} from "../../src/terminal/env";
import { __resetSessionsForTesting } from "../../src/terminal/terminal";
import { __setAccountShellForTesting } from "../../src/terminal/user-shell.ts";
import type { AppRouter } from "../../src/trpc/router";
import { type BasicScenario, createBasicScenario } from "../helpers/scenarios";

describe("relayed calls through the real app", () => {
	let dir: string;
	let logPath: string;
	let scenario: BasicScenario;
	let daemon: Server;
	let spawned: number;
	let spawnFails: boolean;
	let callLog: ReturnType<typeof createRelayedCallLog>;

	beforeEach(async () => {
		dir = mkdtempSync(join(tmpdir(), "fleet-relayed-app-"));
		logPath = join(dir, "relayed-calls.jsonl");
		callLog = createRelayedCallLog(logPath);
		const hostsPath = join(dir, "hosts.json");
		writeFileSync(
			hostsPath,
			JSON.stringify({ Rented: { host_id: "rented-mac", rented: true } }),
		);
		__setAccountShellForTesting(null);
		initTerminalBaseEnv({
			PATH: process.env.PATH ?? "/usr/bin:/bin",
			HOME: dir,
			SHELL: "/bin/sh",
		});
		scenario = await createBasicScenario({
			hostOptions: {
				fleetRelayedCalls: { hostsPath, log: callLog, hostId: "home-mac" },
			},
		});
		spawned = 0;
		spawnFails = false;
		const socketPath = join(dir, "pty-daemon.sock");
		daemon = new Server({
			socketPath,
			daemonVersion: "0.0.0-fleet-relayed-test",
			spawnPty: ({ meta }) => {
				if (spawnFails) throw new Error("no pty left");
				spawned++;
				return {
					pid: 4200,
					meta,
					write() {},
					resize() {},
					kill() {},
					onData() {},
					onExit() {},
				};
			},
		});
		await daemon.listen();
		process.env.SUPERSET_PTY_DAEMON_SOCKET = socketPath;
	});

	afterEach(async () => {
		__resetSessionsForTesting();
		await disposeDaemonClient();
		await daemon.close();
		resetTerminalBaseEnvForTests();
		__setAccountShellForTesting(undefined);
		await scenario.dispose();
		delete process.env.SUPERSET_PTY_DAEMON_SOCKET;
		await callLog.settled();
		rmSync(dir, { recursive: true, force: true });
	});

	const createTerminal = (
		headers: Record<string, string>,
		terminalId?: string,
	) =>
		createTRPCClient<AppRouter>({
			links: [
				httpBatchLink({
					url: "http://host-service.test/trpc",
					transformer: SuperJSON,
					fetch: (url, init) =>
						scenario.host.fetch(
							new Request(url as string, init as RequestInit),
						),
					headers: { authorization: `Bearer ${scenario.host.psk}`, ...headers },
				}),
			],
		}).terminal.createSession.mutate({
			workspaceId: scenario.workspaceId,
			terminalId,
		});
	const log = async () => {
		await callLog.settled();
		return existsSync(logPath)
			? readFileSync(logPath, "utf8")
					.trim()
					.split("\n")
					.map((line) => JSON.parse(line))
			: [];
	};
	const relayedFrom = (machine: string) => ({
		"x-superset-relayed": "1",
		"x-superset-user-id": "user-1",
		"x-superset-client-machine-id": machine,
	});

	test("a rented Mac gets a plain error and no terminal", async () => {
		await expect(createTerminal(relayedFrom("rented-mac"))).rejects.toThrow(
			"The rented Mac can't reach this Mac.",
		);
		expect(spawned).toBe(0);
		expect(await log()).toMatchObject([
			{ machine: "rented-mac", outcome: "refused", terminal: true },
		]);
	});

	test("a home Mac's relayed terminal starts and is logged; a local one isn't", async () => {
		await createTerminal(relayedFrom("other-home-mac"));
		await createTerminal({ "x-superset-client-machine-id": "home-mac" });
		expect(spawned).toBe(2);
		expect(await log()).toEqual([
			{
				ts: expect.any(String),
				user: "user-1",
				machine: "other-home-mac",
				route: "/trpc/terminal.createSession",
				outcome: "allowed",
				terminal: true,
			},
		]);
	});

	test("a relayed terminal the daemon fails to open isn't logged", async () => {
		spawnFails = true;
		await expect(createTerminal(relayedFrom("other-home-mac"))).rejects.toThrow(
			"no pty left",
		);
		expect(await log()).toEqual([]);
	});

	test("a relayed create isn't logged when it finds its terminal still running after a restart", async () => {
		const terminalId = "11111111-1111-4111-8111-111111111111";
		await createTerminal({}, terminalId);
		__resetSessionsForTesting();
		await disposeDaemonClient();
		await createTerminal(relayedFrom("other-home-mac"), terminalId);
		expect(spawned).toBe(1);
		expect(await log()).toEqual([]);
	});
});
