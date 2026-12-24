import { afterAll, afterEach, describe, expect, test } from "bun:test";
import {
	decodeStartedBy,
	FLEET_STARTED_BY_HEADER,
} from "@superset/shared/fleet-agent-lineage";
import type { ApiClient } from "../api-client";
import { resolveHostTarget } from "./resolveHostTarget";

const seen: Headers[] = [];
const relay = Bun.serve({
	port: 0,
	fetch: (request) => {
		seen.push(request.headers);
		return Response.json([{ result: { data: { json: [] } } }]);
	},
});
afterAll(() => relay.stop(true));

const api = {
	host: {
		relayEndpoint: { query: async () => ({ url: relay.url.origin }) },
	},
} as unknown as ApiClient;

describe("resolveHostTarget", () => {
	test("a batch of one query per workspace stays under the host's 16 KiB header limit", async () => {
		const workspaceIds = Array.from({ length: 407 }, () => crypto.randomUUID());
		const host = Bun.serve({
			hostname: "127.0.0.1",
			port: 0,
			fetch: (request) => {
				const inputs = JSON.parse(
					new URL(request.url).searchParams.get("input") ?? "{}",
				) as Record<string, { json: { workspaceId: string } }>;
				return Response.json(
					Object.values(inputs).map((input) => ({
						result: {
							data: {
								json: {
									paneId: null,
									tabId: null,
									layout: { activeTabId: input.json.workspaceId, tabs: [] },
								},
							},
						},
					})),
				);
			},
		});
		try {
			const target = await resolveHostTarget({
				requestedHostId: "snapshot-host",
				organizationId: "1c0587c9-a74c-423c-ae40-b97296ad9b27",
				userJwt: "",
				api: {
					host: {
						relayEndpoint: { query: async () => ({ url: host.url.origin }) },
					},
				} as unknown as ApiClient,
			});
			const layouts = await Promise.all(
				workspaceIds.map((workspaceId) =>
					target.client.panes.list.query({ workspaceId }),
				),
			);
			expect(layouts.map((result) => result.layout.activeTabId)).toEqual(
				workspaceIds,
			);
		} finally {
			host.stop(true);
		}
	});

	describe("run by an agent", () => {
		const agentEnv = {
			SUPERSET_AGENT_ID: "claude",
			SUPERSET_AGENT_LAUNCH_ID: "launch",
			SUPERSET_TERMINAL_ID: "terminal",
			SUPERSET_WORKSPACE_ID: "workspace",
		};
		const before = Object.keys(agentEnv).map(
			(name) => [name, process.env[name]] as const,
		);
		afterEach(() => {
			for (const [name, value] of before) {
				if (value === undefined) delete process.env[name];
				else process.env[name] = value;
			}
		});

		test("a launch on another host names the agent beside the usual headers", async () => {
			Object.assign(process.env, agentEnv);
			const target = await resolveHostTarget({
				requestedHostId: "some-other-host",
				organizationId: crypto.randomUUID(),
				userJwt: "user-jwt",
				api,
			});

			await target.client.agents.run.mutate({
				workspaceId: "11111111-1111-4111-8111-111111111111",
				agent: "claude",
				prompt: "Build slice 2",
			});

			const headers = seen.at(-1);
			expect(
				decodeStartedBy(headers?.get(FLEET_STARTED_BY_HEADER) ?? undefined),
			).toMatchObject({ terminalId: "terminal", launchId: "launch" });
			expect(headers?.get("authorization")).toBe("Bearer user-jwt");
			expect(headers?.get("x-superset-client-machine-id")).toBeTruthy();

			await target.client.workspace.list.query();
			expect(seen.at(-1)?.get(FLEET_STARTED_BY_HEADER)).toBeNull();
		});
	});

	test("a cloud workspace calls the relay with no bearer, so its firewall-added credential is what counts", async () => {
		const target = await resolveHostTarget({
			requestedHostId: "some-other-host",
			organizationId: "1c0587c9-a74c-423c-ae40-b97296ad9b27",
			userJwt: "",
			api,
		});

		await target.client.workspace.list.query();

		expect(target.kind).toBe("remote");
		expect(seen.at(-1)?.get("authorization")).toBeNull();
	});

	test("a signed-in caller still sends its bearer to the relay", async () => {
		const target = await resolveHostTarget({
			requestedHostId: "some-other-host",
			organizationId: "1c0587c9-a74c-423c-ae40-b97296ad9b27",
			userJwt: "user-jwt",
			api,
		});

		await target.client.workspace.list.query();

		expect(seen.at(-1)?.get("authorization")).toBe("Bearer user-jwt");
	});

	test("an API key is traded for a JWT before it reaches the relay", async () => {
		const target = await resolveHostTarget({
			requestedHostId: "some-other-host",
			organizationId: "1c0587c9-a74c-423c-ae40-b97296ad9b27",
			userJwt: "sk_live_remote",
			api,
			fetchImpl: (async () =>
				Response.json({
					token: "minted.jwt.token",
				})) as unknown as typeof fetch,
		});

		await target.client.workspace.list.query();

		expect(seen.at(-1)?.get("authorization")).toBe("Bearer minted.jwt.token");
		expect(target.ws.token).toBe("minted.jwt.token");
	});

	test("explains that the cloud is not one host", async () => {
		await expect(
			resolveHostTarget({
				requestedHostId: "cloud",
				organizationId: "1c0587c9-a74c-423c-ae40-b97296ad9b27",
				userJwt: "a.b.c",
				api,
			}),
		).rejects.toThrow("`--host cloud` is not one host");
	});
});
