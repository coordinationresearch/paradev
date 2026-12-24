import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "@superset/pty-daemon";
import {
	encodeStartedBy,
	FLEET_STARTED_BY_HEADER,
	type StartedBy,
} from "@superset/shared/fleet-agent-lineage";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { sql } from "drizzle-orm";
import SuperJSON from "superjson";
import { hostAgentConfigs } from "../../src/db/schema";
import { disposeDaemonClient } from "../../src/terminal/daemon-client-singleton";
import {
	initTerminalBaseEnv,
	resetTerminalBaseEnvForTests,
} from "../../src/terminal/env";
import { __resetSessionsForTesting } from "../../src/terminal/terminal";
import { __setAccountShellForTesting } from "../../src/terminal/user-shell.ts";
import type { AppRouter } from "../../src/trpc/router";
import { cloudFlows } from "../helpers/cloud-fakes";
import { type BasicScenario, createBasicScenario } from "../helpers/scenarios";

describe("agent lineage through the real app", () => {
	let dir: string;
	let scenario: BasicScenario;
	let daemon: Server;
	let lead: StartedBy;

	beforeEach(async () => {
		dir = mkdtempSync(join(tmpdir(), "fleet-lineage-app-"));
		__setAccountShellForTesting(null);
		initTerminalBaseEnv({
			PATH: process.env.PATH ?? "/usr/bin:/bin",
			HOME: dir,
			SHELL: "/bin/sh",
		});
		scenario = await createBasicScenario({
			hostOptions: { apiOverrides: cloudFlows.workspaceCreateOk() },
		});
		scenario.host.db
			.insert(hostAgentConfigs)
			.values({
				id: "claude-config",
				presetId: "claude",
				command: "claude",
				promptTransport: "argv",
				resumeArgsJson: JSON.stringify(["--resume"]),
				label: "Claude",
				displayOrder: 0,
			})
			.run();
		lead = {
			hostId: "lead-mac",
			workspaceId: "lead-workspace",
			terminalId: "lead-terminal",
			launchId: "lead-launch",
		};
		const socketPath = join(dir, "pty-daemon.sock");
		daemon = new Server({
			socketPath,
			daemonVersion: "0.0.0-fleet-lineage-test",
			spawnPty: ({ meta }) => ({
				pid: 4200,
				meta,
				write() {},
				resize() {},
				kill() {},
				onData() {},
				onExit() {},
			}),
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
		rmSync(dir, { recursive: true, force: true });
	});

	const client = (startedBy?: string) =>
		createTRPCClient<AppRouter>({
			links: [
				httpBatchLink({
					url: "http://host-service.test/trpc",
					transformer: SuperJSON,
					fetch: (url, init) =>
						scenario.host.fetch(
							new Request(url as string, init as RequestInit),
						),
					headers: {
						authorization: `Bearer ${scenario.host.psk}`,
						...(startedBy ? { [FLEET_STARTED_BY_HEADER]: startedBy } : {}),
					},
				}),
			],
		});
	const byLead = () => client(encodeStartedBy(lead));
	const run = (
		from: ReturnType<typeof client>,
		conversation: {
			continueTerminalId?: string;
			resumeSessionId?: string;
		} = {},
	) =>
		from.agents.run.mutate({
			workspaceId: scenario.workspaceId,
			agent: "claude",
			prompt: "Build slice 2",
			...conversation,
		});
	const rows = async () => (await client().fleetLineage.snapshot.query()).rows;

	test("an agent another agent runs is its child, and one a person runs or that it resumes is not", async () => {
		await run(client());
		await run(client("not a header"));
		await run(byLead(), { resumeSessionId: crypto.randomUUID() });
		expect(await rows()).toEqual([]);
		const { sessionId } = await run(byLead());
		expect(await rows()).toMatchObject([
			{
				id: sessionId,
				kind: "agent",
				workspaceId: scenario.workspaceId,
				parentHostId: "lead-mac",
				parentTerminalId: "lead-terminal",
				parentLaunchId: "lead-launch",
				endedAt: null,
			},
		]);
	});

	test("a prompt sent into a running agent does not make it a child", async () => {
		const { sessionId } = await run(client());
		await client().notifications.hook.mutate({
			eventType: "Start",
			terminalId: sessionId,
			agent: { agentId: "claude", sessionId: "session-1" },
			launchId: "launch-1",
		});
		expect(
			(await run(byLead(), { continueTerminalId: sessionId })).sessionId,
		).toBe(sessionId);
		expect(await rows()).toEqual([]);
	});

	test("an agent launched with its new workspace is a child, and stays one once archived", async () => {
		const created = await byLead().workspaces.create.mutate({
			projectId: scenario.projectId,
			name: "Slice 2",
			branch: "slice-2",
			agents: [{ agent: "claude", prompt: "Build slice 2" }],
		});
		const [agent] = created.agents;
		if (!agent?.ok) throw new Error("the agent did not launch");
		expect(await rows()).toMatchObject([
			{ id: agent.sessionId, workspaceId: created.workspace.id },
		]);
		await client().workspaceCleanup.destroy.mutate({
			workspaceId: created.workspace.id,
			force: true,
		});
		expect(await rows()).toMatchObject([
			{ id: agent.sessionId, endedAt: expect.any(Number) },
		]);
	});

	test("a launch works when lineage cannot be written", async () => {
		scenario.host.db.run(sql`DROP TABLE fleet_agent_lineage`);
		expect((await run(byLead())).kind).toBe("terminal");
	});

	test("only an agent can register a run, and only with a web link", async () => {
		const input = { title: "Slice 3", engine: "codex" };
		await expect(
			client().fleetLineage.registerRun.mutate(input),
		).rejects.toThrow("Only an agent");
		await expect(
			byLead().fleetLineage.registerRun.mutate({
				...input,
				link: "javascript:alert(1)",
			}),
		).rejects.toThrow("http://");
		const { id } = await byLead().fleetLineage.registerRun.mutate(input);
		await client().fleetLineage.endRun.mutate({ id });
		expect(await rows()).toMatchObject([
			{
				id,
				kind: "run",
				runStatus: "done",
				parentTerminalId: "lead-terminal",
			},
		]);
	});
});
