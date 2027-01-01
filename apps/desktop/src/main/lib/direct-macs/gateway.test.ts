import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import {
	createServer,
	type IncomingMessage,
	request,
	type Server,
	type ServerResponse,
} from "node:http";
import type { Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	DIRECT_HEADER,
	DIRECT_LOST,
	DIRECT_NOT_SENT,
	DIRECT_PROTOCOL,
} from "shared/types/direct-macs";
import type { Upstream } from "./direct-link";
import { createGateway, type Gateway } from "./gateway";

let root: string;
let host: Server;
let gateway: Gateway;
let upstream: Upstream | null;
let failures: string[];
let seen: { url?: string; headers: IncomingMessage["headers"]; body: string }[];
let answer: (request: IncomingMessage, response: ServerResponse) => void;

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "pfd-"));
	seen = [];
	failures = [];
	answer = (_request, response) => response.end("ok");
	host = createServer((incoming, response) => {
		let body = "";
		incoming.on("data", (chunk) => {
			body += chunk;
		});
		incoming.on("end", () => {
			seen.push({ url: incoming.url, headers: incoming.headers, body });
			answer(incoming, response);
		});
	});
	host.on("upgrade", (incoming, socket: Socket) => {
		seen.push({ url: incoming.url, headers: incoming.headers, body: "" });
		socket.write(
			"HTTP/1.1 101 Switching Protocols\r\nupgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-accept: x\r\n\r\n",
		);
		socket.on("data", (data) => socket.write(data));
		socket.on("error", () => {});
	});
	const socketPath = join(root, "host");
	await new Promise<void>((resolve) => host.listen(socketPath, resolve));
	upstream = { socketPath, secret: "far-secret" };
	gateway = await createGateway({
		origins: new Set(["null", "file://"]),
		userId: () => "user-1",
		upstream: () => upstream,
		onFailure: (reason) => failures.push(reason),
	});
});
afterEach(() => {
	gateway.close();
	host.close();
	host.closeAllConnections();
	rmSync(root, { recursive: true, force: true });
});

interface Answer {
	status: number;
	headers: IncomingMessage["headers"];
	body: string;
}

function call(
	path: string,
	headers: Record<string, string> = {},
	body = "",
	method = "POST",
	origin: string | null = "null",
): Promise<Answer> {
	return new Promise((resolve, reject) => {
		const sent = request(
			{
				host: "127.0.0.1",
				port: gateway.port,
				path,
				method,
				agent: false,
				headers: {
					...(origin === null ? {} : { origin }),
					[DIRECT_HEADER]: gateway.capability,
					...headers,
				},
			},
			(response) => {
				let text = "";
				response.on("data", (chunk) => {
					text += chunk;
				});
				response.on("error", reject);
				response.on("end", () =>
					resolve({
						status: response.statusCode ?? 0,
						headers: response.headers,
						body: text,
					}),
				);
			},
		);
		sent.on("error", reject);
		sent.end(body);
	});
}

function dial(
	protocol: string,
	headers: Record<string, string> = {},
): Promise<{ status: number; socket: Socket | null }> {
	return new Promise((resolve, reject) => {
		const sent = request({
			host: "127.0.0.1",
			port: gateway.port,
			path: "/terminal/t1?seq=new&token=mine&relayed=0",
			agent: false,
			headers: {
				origin: "file://",
				connection: "Upgrade",
				upgrade: "websocket",
				"sec-websocket-protocol": protocol,
				...headers,
			},
		});
		sent.on("upgrade", (_response, socket: Socket) =>
			resolve({ status: 101, socket }),
		);
		sent.on("response", (response) => {
			response.resume();
			resolve({ status: response.statusCode ?? 0, socket: null });
		});
		sent.on("error", reject);
		sent.end();
	});
}

describe("who may use it", () => {
	test.each([
		["a wrong capability", { [DIRECT_HEADER]: "x".repeat(43) }],
		["another page", { origin: "https://example.com" }],
		["a rebound name", { host: "evil.example" }],
	])("refuses %s, and says nothing was sent", async (_name, headers) => {
		const answer = await call("/trpc/a", headers);
		expect(answer.status).toBe(403);
		expect(answer.headers[DIRECT_HEADER]).toBe(DIRECT_NOT_SENT);
		expect(gateway.counts.refused).toBe(1);
		expect(seen).toEqual([]);
	});

	// What a packaged window's requests look like: on 2026-12-23 requiring an
	// origin refused every one of them, while tests that sent one passed.
	test("lets our window in without an Origin, but not without the capability", async () => {
		const send = (headers: Record<string, string>) =>
			call("/trpc/a", headers, "{}", "POST", null);
		expect((await send({})).status).toBe(200);
		expect(seen).toHaveLength(1);
		expect((await send({ [DIRECT_HEADER]: "wrong" })).status).toBe(403);
		expect((await send({ host: "evil.example" })).status).toBe(403);
		expect(seen).toHaveLength(1);
	});

	// Studio32 on 2026-12-30 counted 5 on one gateway, and nothing said what they were.
	test("tells a program without a capability from our own window, and keeps what each asked", async () => {
		const port = gateway.port;
		const stranger = await fetch(`http://127.0.0.1:${port}/x?token=secret`);
		expect(stranger.status).toBe(403);
		expect(gateway.counts).toMatchObject({ refused: 0, strangers: 1 });
		expect((await dial("vite-hmr")).status).toBe(403);
		expect(gateway.counts).toMatchObject({ refused: 0, strangers: 2 });
		await call("/trpc/a", { [DIRECT_HEADER]: "wrong" });
		await dial(`${DIRECT_PROTOCOL}, wrong`);
		await call("/terminal/sessions");
		expect(gateway.counts).toMatchObject({ refused: 3, strangers: 2 });
		expect(gateway.counts.refusals.map(({ path, why }) => [path, why])).toEqual(
			[
				["/x", "no capability"],
				["/terminal/t1", "no capability"],
				["/trpc/a", "wrong capability"],
				["/terminal/t1", "wrong capability"],
				["/terminal/sessions", "path"],
			],
		);
		await call("/trpc/a", { host: "evil.example" });
		expect(gateway.counts.refusals).toHaveLength(5);
		expect(gateway.counts.refusals.at(-1)?.why).toBe("name");
		expect(JSON.stringify(gateway.counts)).not.toContain("secret");
	});

	test("counts only a capability really offered as ours, and never keeps a login", async () => {
		await call("/trpc/a", { [DIRECT_HEADER]: "" });
		await dial(DIRECT_PROTOCOL);
		const preflight = (names: string) =>
			call(
				"/trpc/a",
				{
					origin: "https://example.com",
					[DIRECT_HEADER]: "",
					"access-control-request-headers": names,
				},
				"",
				"OPTIONS",
			);
		await preflight(`x-not-${DIRECT_HEADER}`);
		expect(gateway.counts).toMatchObject({ refused: 0, strangers: 3 });
		await preflight(`content-type, ${DIRECT_HEADER}`);
		expect(gateway.counts).toMatchObject({ refused: 1, strangers: 3 });
		for (const target of [
			"http://me:secret@localhost/trpc/a?token=secret",
			"//me:secret@localhost/trpc/a",
		]) {
			await call(target, { [DIRECT_HEADER]: "wrong" });
			expect(gateway.counts.refusals.at(-1)?.path).toBe("/trpc/a");
		}
		expect(JSON.stringify(gateway.counts)).not.toContain("secret");
	});

	test("counts a socket turned away for its path", async () => {
		const sent = request({
			host: "127.0.0.1",
			port: gateway.port,
			path: "//terminal/t1",
			agent: false,
			headers: {
				origin: "file://",
				connection: "Upgrade",
				upgrade: "websocket",
				"sec-websocket-protocol": `${DIRECT_PROTOCOL}, ${gateway.capability}`,
			},
		});
		const status = await new Promise((resolve, reject) => {
			sent.on("response", (response) => {
				response.resume();
				resolve(response.statusCode);
			});
			sent.on("error", reject);
			sent.end();
		});
		expect(status).toBe(404);
		expect(gateway.counts.refused).toBe(1);
		expect(gateway.counts.refusals.at(-1)?.why).toBe("path");
	});

	test("refuses sockets the same way", async () => {
		const good = `${DIRECT_PROTOCOL}, ${gateway.capability}`;
		expect((await dial(`${DIRECT_PROTOCOL}, wrong`)).status).toBe(403);
		expect((await dial(good, { origin: "https://a.com" })).status).toBe(403);
		expect((await dial(good, { host: "evil.example" })).status).toBe(403);
		expect((await dial(good, { origin: "" })).status).toBe(403);
		expect(seen).toEqual([]);
	});

	test("answers a preflight without letting anything through", async () => {
		const answer = await call(
			"/trpc/a",
			{ [DIRECT_HEADER]: "", "access-control-request-headers": "x-a" },
			"",
			"OPTIONS",
		);
		expect(answer.status).toBe(204);
		expect(answer.headers["access-control-allow-origin"]).toBe("null");
		expect(answer.headers["access-control-allow-headers"]).toBe("x-a");
		expect(seen).toEqual([]);
	});

	test("serves only the host's tRPC over HTTP", async () => {
		const answer = await call("/terminal/sessions");
		expect(answer.status).toBe(404);
		expect(answer.headers[DIRECT_HEADER]).toBe(DIRECT_NOT_SENT);
		expect((await call("//trpc/a")).status).toBe(404);
		expect(seen).toEqual([]);
	});
});

describe("what the host sees", () => {
	test("a relayed caller, whatever the window claims", async () => {
		await call(
			"/trpc/a?batch=1",
			{
				authorization: "Bearer mine",
				"x-superset-relayed": "0",
				"x-superset-user-id": "someone-else",
				"x-superset-client-machine-id": "m",
			},
			'{"a":1}',
		);
		expect(seen[0]?.url).toBe("/trpc/a?batch=1");
		expect(seen[0]?.body).toBe('{"a":1}');
		expect(seen[0]?.headers).toMatchObject({
			authorization: "Bearer far-secret",
			"x-superset-relayed": "1",
			"x-superset-user-id": "user-1",
			"x-superset-client-machine-id": "m",
		});
		expect(seen[0]?.headers[DIRECT_HEADER]).toBeUndefined();
	});

	test("the same on a socket, which then carries bytes both ways", async () => {
		const { socket } = await dial(`${DIRECT_PROTOCOL}, ${gateway.capability}`);
		const url = new URL(seen[0]?.url ?? "", "http://h");
		expect(url.searchParams.getAll("relayed")).toEqual(["1"]);
		expect(url.searchParams.getAll("token")).toEqual(["far-secret"]);
		expect(url.searchParams.get("seq")).toBe("new");
		expect(seen[0]?.headers["sec-websocket-protocol"]).toBeUndefined();
		expect(gateway.sockets()).toBe(1);
		const echoed = new Promise((resolve) => socket?.once("data", resolve));
		socket?.write("keys");
		expect(String(await echoed)).toBe("keys");
		const closed = new Promise((resolve) => socket?.once("close", resolve));
		gateway.dropAll();
		await closed;
	});
});

describe("when it can't deliver", () => {
	test("says not-sent when the link is down or nothing listens", async () => {
		const { socketPath, secret } = upstream as Upstream;
		upstream = null;
		expect((await call("/trpc/a")).headers[DIRECT_HEADER]).toBe(
			DIRECT_NOT_SENT,
		);
		upstream = { socketPath: `${socketPath}-gone`, secret };
		expect((await call("/trpc/a")).headers[DIRECT_HEADER]).toBe(
			DIRECT_NOT_SENT,
		);
		expect(seen).toEqual([]);
	});

	test("says lost, never not-sent, once the host has the request", async () => {
		answer = (incoming) => incoming.socket.destroy();
		const result = await call("/trpc/create", {}, "{}");
		expect(result.headers[DIRECT_HEADER]).toBe(DIRECT_LOST);
		expect(seen).toHaveLength(1);
		expect(failures).toHaveLength(1);
	});

	test("also when a kept connection dies under a second request", async () => {
		await call("/trpc/a");
		answer = (incoming) => incoming.socket.destroy();
		const result = await call("/trpc/create", {}, "{}");
		expect(result.headers[DIRECT_HEADER]).toBe(DIRECT_LOST);
	});

	test("cuts an answer short instead of ending it early", async () => {
		answer = (incoming, response) => {
			response.writeHead(200, { "content-length": "100" });
			response.write("half");
			setTimeout(() => incoming.socket.destroy(), 20);
		};
		await expect(call("/trpc/a")).rejects.toThrow();
	});

	test("a 401 passes through and is never called not-sent", async () => {
		answer = (_request, response) => {
			response.statusCode = 401;
			response.end("no");
		};
		const { status, body, headers } = await call("/trpc/a");
		expect([status, body]).toEqual([401, "no"]);
		expect(headers[DIRECT_HEADER]).toBeUndefined();
		expect(seen).toHaveLength(1);
	});

	test("closes every connection, so Chromium never resends one", async () => {
		expect((await call("/trpc/a")).headers.connection).toBe("close");
	});
});
