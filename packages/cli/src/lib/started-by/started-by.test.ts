import { describe, expect, test } from "bun:test";
import {
	decodeStartedBy,
	FLEET_STARTED_BY_HEADER,
} from "@superset/shared/fleet-agent-lineage";
import {
	type LiveAgent,
	type StartedByOptions,
	startedByHeader,
} from "./started-by";

const env = {
	SUPERSET_AGENT_ID: "claude",
	SUPERSET_AGENT_LAUNCH_ID: "launch",
	SUPERSET_TERMINAL_ID: "terminal",
	SUPERSET_WORKSPACE_ID: "workspace",
};
const live: LiveAgent = {
	terminalId: "terminal",
	launchId: "launch",
	agentSessionId: "session",
	chatSessionId: "chat",
};

const sent = async (paths: string[], options: StartedByOptions = {}) => {
	const headers = await startedByHeader(
		paths.map((path) => ({ path })),
		"organization",
		{ env, hostId: "this-mac", listAgents: async () => [live], ...options },
	);
	return decodeStartedBy(headers[FLEET_STARTED_BY_HEADER]);
};

describe("startedByHeader", () => {
	test.each([
		"agents.run",
		"sessions.create",
		"workspaces.create",
		"workspaces.createLocal",
		"workspaces.createSession",
		"fleetLineage.registerRun",
	])("%s names the agent that ran the CLI", async (path) => {
		expect(await sent(["workspace.list", path])).toEqual({
			hostId: "this-mac",
			workspaceId: "workspace",
			terminalId: "terminal",
			agentId: "claude",
			launchId: "launch",
			agentSessionId: "session",
			chatSessionId: "chat",
		});
	});

	test("a request that starts nothing carries no name and asks the host nothing", async () => {
		let asked = 0;
		const listAgents = async () => {
			asked++;
			return [live];
		};
		expect(
			await sent(["terminalAgents.resume", "workspace.list"], { listAgents }),
		).toBeUndefined();
		expect(asked).toBe(0);
	});

	test.each(
		Object.keys(env),
	)("a shell without %s is a person's", async (name) => {
		expect(
			await sent(["agents.run"], { env: { ...env, [name]: undefined } }),
		).toBeUndefined();
	});

	test.each([
		["no agent", []],
		["another agent", [{ ...live, launchId: "later-launch" }]],
	])("names no one when the terminal now holds %s", async (_, agents) => {
		expect(
			await sent(["agents.run"], { listAgents: async () => agents }),
		).toBeUndefined();
	});

	test.each([
		["does not answer in time", () => new Promise<LiveAgent[]>(() => {})],
		[
			"is not running",
			() => {
				throw new Error("not running");
			},
		],
	])("still names the agent, without its session, when the host %s", async (_, listAgents) => {
		const startedBy = await sent(["agents.run"], { listAgents, timeoutMs: 5 });
		expect(startedBy).toMatchObject({ launchId: "launch" });
		expect(startedBy?.agentSessionId).toBeUndefined();
	});
});
