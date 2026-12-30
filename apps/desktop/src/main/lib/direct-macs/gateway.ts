// Fleet: the local door to one other Mac's host service. It knows only the
// direct route; anything it can't send there goes back to the window, which
// uses the relay as before.
import { randomBytes, timingSafeEqual } from "node:crypto";
import {
	Agent,
	createServer,
	type IncomingHttpHeaders,
	type IncomingMessage,
	request,
	type ServerResponse,
} from "node:http";
import type { AddressInfo, Socket } from "node:net";
import type { Duplex } from "node:stream";
import {
	buildUpstreamHeaders,
	SUPERSET_RELAYED_HEADER,
	SUPERSET_RELAYED_QUERY_PARAM,
} from "@superset/shared/host-routing";
import {
	DIRECT_HEADER,
	DIRECT_LOST,
	DIRECT_NOT_SENT,
	DIRECT_PROTOCOL,
} from "shared/types/direct-macs";
import type { Upstream } from "./direct-link";

/** The relay's own limit on a host's first byte. */
const ANSWER_LIMIT_MS = 65_000;
/** Under Node's 5 s default, so we never write into a connection the host just closed. */
const UPSTREAM_IDLE_MS = 3_000;
const HTTP_ROOTS = ["/trpc/", "/chat-v3/trpc/"];
const HOP_HEADERS = new Set([
	"connection",
	"keep-alive",
	"proxy-connection",
	"te",
	"trailer",
	"transfer-encoding",
	"upgrade",
]);

export interface GatewayOptions {
	/** `Origin` values the app's own windows send, when they send one. */
	origins: ReadonlySet<string>;
	userId(): string;
	upstream(): Upstream | null;
	onFailure(reason: string): void;
}

export interface GatewayCounts {
	direct: number;
	notSent: number;
	lost: number;
	/** Turned away here though it offered a capability. Our own windows never should be. */
	refused: number;
	/** Turned away with none offered: another program on this Mac, such as one trying ports. */
	strangers: number;
	/** The last few of both, newest last. */
	refusals: Refusal[];
}

export interface Refusal {
	at: string;
	status: number;
	method: string;
	/** Without its query, or a name and password, which can hold secrets. */
	path: string;
	origin: string | null;
	why: "name" | "origin" | "no capability" | "wrong capability" | "path";
}

const REFUSALS_KEPT = 5;

export interface Gateway {
	port: number;
	capability: string;
	counts: GatewayCounts;
	/** Open sockets, such as terminals. */
	sockets(): number;
	/** Ends everything in flight; the door stays open. */
	dropAll(): void;
	close(): void;
}

function sameText(given: string, expected: string): boolean {
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

function offeredProtocols(request: IncomingMessage): string[] {
	return (request.headers["sec-websocket-protocol"] ?? "")
		.split(",")
		.map((protocol) => protocol.trim());
}

/** A request target's path alone: its query and an absolute one's login stay out. */
function barePath(target: string): string {
	try {
		return new URL(target, "http://127.0.0.1").pathname.slice(0, 120);
	} catch {
		return "unreadable";
	}
}

/** The headers a relayed request reaches a host with. */
export function upstreamHeaders(
	incoming: IncomingHttpHeaders,
	upstream: Upstream,
	userId: string,
): Record<string, string> {
	const headers = new Headers();
	for (const [key, value] of Object.entries(incoming)) {
		if (value === undefined || HOP_HEADERS.has(key)) continue;
		if (key === DIRECT_HEADER || key === "content-length") continue;
		headers.set(key, Array.isArray(value) ? value.join(", ") : value);
	}
	return {
		...buildUpstreamHeaders(headers, userId),
		host: "127.0.0.1",
		// Mandatory: without it the host takes the caller for a local one and
		// would hand out the user's API token.
		[SUPERSET_RELAYED_HEADER]: "1",
		authorization: `Bearer ${upstream.secret}`,
	};
}

/** The path a relayed socket opens on the host. */
export function upstreamSocketPath(url: string, secret: string): string {
	const target = new URL(url, "http://127.0.0.1");
	target.searchParams.set("token", secret);
	target.searchParams.set(SUPERSET_RELAYED_QUERY_PARAM, "1");
	return `${target.pathname}${target.search}`;
}

export async function createGateway(options: GatewayOptions): Promise<Gateway> {
	const capability = randomBytes(32).toString("base64url");
	const counts: GatewayCounts = {
		direct: 0,
		notSent: 0,
		lost: 0,
		refused: 0,
		strangers: 0,
		refusals: [],
	};
	const open = new Set<Socket | Duplex>();
	const agent = new Agent({
		keepAlive: true,
		timeout: UPSTREAM_IDLE_MS,
		maxFreeSockets: 4,
	});
	let port = 0;
	let sockets = 0;

	// `Host` stops DNS rebinding. Browser panes also send a `null` origin, so
	// the capability is what really keeps other pages and processes out.
	const toOurName = (incoming: IncomingMessage): boolean =>
		incoming.headers.host === `127.0.0.1:${port}`;
	const fromOurOrigin = (incoming: IncomingMessage): boolean =>
		options.origins.has(incoming.headers.origin ?? "");
	// Electron sends no `Origin` or preflight with a packaged (`file://`)
	// window's fetches, though it does with its sockets. A web page can't leave
	// it out: the capability's header makes its browser ask first, with one.
	const fromOurWindow = (incoming: IncomingMessage): boolean =>
		toOurName(incoming) &&
		(incoming.headers.origin === undefined || fromOurOrigin(incoming));

	const allow = (incoming: IncomingMessage, response: ServerResponse): void => {
		response.setHeader(
			"access-control-allow-origin",
			incoming.headers.origin ?? "null",
		);
		response.setHeader("access-control-expose-headers", "*");
		response.setHeader("vary", "origin");
		// Chromium resends any request, a mutation included, when a reused
		// connection dies before answering. A connection used once is never resent.
		response.setHeader("connection", "close");
	};

	const verdict = (response: ServerResponse, value: string): void => {
		if (value === DIRECT_NOT_SENT) counts.notSent++;
		else counts.lost++;
		if (response.headersSent) {
			response.destroy();
			return;
		}
		response.writeHead(503, { [DIRECT_HEADER]: value });
		response.end();
	};

	const countRefusal = (
		incoming: IncomingMessage,
		status: number,
		why: Refusal["why"],
	): void => {
		const asked = incoming.headers["access-control-request-headers"] ?? "";
		const [protocol, given] = offeredProtocols(incoming);
		const offered =
			Boolean(incoming.headers[DIRECT_HEADER]) ||
			(incoming.headers.upgrade !== undefined &&
				protocol === DIRECT_PROTOCOL &&
				Boolean(given)) ||
			// A preflight names the headers its request will carry.
			(incoming.method === "OPTIONS" &&
				asked
					.split(",")
					.some((name) => name.trim().toLowerCase() === DIRECT_HEADER));
		if (offered) counts.refused++;
		else counts.strangers++;
		counts.refusals.push({
			at: new Date().toISOString(),
			status,
			method: incoming.method ?? "",
			path: barePath(incoming.url ?? ""),
			origin: incoming.headers.origin?.slice(0, 120) ?? null,
			why: offered || why !== "wrong capability" ? why : "no capability",
		});
		counts.refusals.splice(0, counts.refusals.length - REFUSALS_KEPT);
	};

	/** Nothing reached the host, and the window must hear so to use the relay. */
	const refuseHttp = (
		incoming: IncomingMessage,
		response: ServerResponse,
		status: number,
		why: Refusal["why"],
	): void => {
		countRefusal(incoming, status, why);
		response
			.writeHead(status, {
				connection: "close",
				[DIRECT_HEADER]: DIRECT_NOT_SENT,
			})
			.end();
	};

	const forward = (
		incoming: IncomingMessage,
		response: ServerResponse,
		upstream: Upstream,
		body: Buffer,
	): void => {
		let connected = false;
		let over = false;
		const lose = (reason: string) => {
			if (over) return;
			over = true;
			clearTimeout(limit);
			call.destroy();
			options.onFailure(reason);
			// ssh accepts for a dead far end, so a connection counts as sent.
			verdict(response, connected ? DIRECT_LOST : DIRECT_NOT_SENT);
		};
		const headers = upstreamHeaders(
			incoming.headers,
			upstream,
			options.userId(),
		);
		if (body.length > 0) headers["content-length"] = String(body.length);
		const call = request(
			{
				socketPath: upstream.socketPath,
				method: incoming.method,
				path: incoming.url,
				agent,
				headers,
			},
			(answer) => {
				clearTimeout(limit);
				if (over || response.destroyed) {
					answer.destroy();
					return;
				}
				for (const [key, value] of Object.entries(answer.headers)) {
					if (value === undefined || HOP_HEADERS.has(key)) continue;
					if (key.startsWith("access-control-") || key === DIRECT_HEADER) {
						continue;
					}
					response.setHeader(key, value);
				}
				counts.direct++;
				response.writeHead(answer.statusCode ?? 502);
				answer.on("error", () => lose("answer cut short"));
				answer.on("aborted", () => lose("answer cut short"));
				answer.on("end", () => {
					over = true;
				});
				answer.pipe(response);
			},
		);
		const limit = setTimeout(() => lose("no answer"), ANSWER_LIMIT_MS);
		call.on("socket", (socket) => {
			if (!socket.connecting) connected = true;
			else socket.once("connect", () => (connected = true));
			// A kept connection comes round again with its listener on it.
			if (open.has(socket)) return;
			open.add(socket);
			socket.once("close", () => open.delete(socket));
		});
		call.on("error", () => lose("connection failed"));
		// The window gave up: stop the host's work, and blame nobody.
		response.once("close", () => {
			if (over || response.writableFinished) return;
			over = true;
			clearTimeout(limit);
			call.destroy();
		});
		call.end(body);
	};

	const server = createServer((incoming, response) => {
		if (!fromOurWindow(incoming)) {
			refuseHttp(
				incoming,
				response,
				403,
				toOurName(incoming) ? "origin" : "name",
			);
			return;
		}
		allow(incoming, response);
		if (incoming.method === "OPTIONS") {
			response
				.writeHead(204, {
					"access-control-allow-methods": "GET, POST",
					"access-control-allow-headers":
						incoming.headers["access-control-request-headers"] ?? "",
					"access-control-max-age": "7200",
				})
				.end();
			return;
		}
		const given = incoming.headers[DIRECT_HEADER];
		if (typeof given !== "string" || !sameText(given, capability)) {
			refuseHttp(incoming, response, 403, "wrong capability");
			return;
		}
		const url = incoming.url ?? "";
		if (!HTTP_ROOTS.some((root) => url.startsWith(root))) {
			refuseHttp(incoming, response, 404, "path");
			return;
		}
		if (!options.upstream()) {
			verdict(response, DIRECT_NOT_SENT);
			return;
		}
		const chunks: Buffer[] = [];
		incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
		incoming.on("end", () => {
			const upstream = options.upstream();
			if (!upstream) verdict(response, DIRECT_NOT_SENT);
			else forward(incoming, response, upstream, Buffer.concat(chunks));
		});
	});

	server.on("connection", (socket) => {
		open.add(socket);
		socket.once("close", () => open.delete(socket));
	});

	server.on("upgrade", (incoming, client: Duplex, head: Buffer) => {
		client.on("error", () => client.destroy());
		const refuse = (status: string) => {
			client.end(
				`HTTP/1.1 ${status}\r\nconnection: close\r\ncontent-length: 0\r\n\r\n`,
			);
		};
		const [protocol, given = ""] = offeredProtocols(incoming);
		if (
			!toOurName(incoming) ||
			!fromOurOrigin(incoming) ||
			protocol !== DIRECT_PROTOCOL ||
			!sameText(given, capability)
		) {
			countRefusal(
				incoming,
				403,
				!toOurName(incoming)
					? "name"
					: fromOurOrigin(incoming)
						? "wrong capability"
						: "origin",
			);
			refuse("403 Forbidden");
			return;
		}
		const url = incoming.url ?? "";
		if (!url.startsWith("/") || url.startsWith("//")) {
			countRefusal(incoming, 404, "path");
			refuse("404 Not Found");
			return;
		}
		const upstream = options.upstream();
		if (!upstream) {
			counts.notSent++;
			refuse("503 Service Unavailable");
			return;
		}
		const headers = upstreamHeaders(
			incoming.headers,
			upstream,
			options.userId(),
		);
		delete headers["sec-websocket-protocol"];
		const call = request({
			socketPath: upstream.socketPath,
			path: upstreamSocketPath(url, upstream.secret),
			agent: false,
			headers: { ...headers, connection: "Upgrade", upgrade: "websocket" },
			timeout: ANSWER_LIMIT_MS,
		});
		call.on("timeout", () => call.destroy());
		call.on("response", (answer) => {
			answer.resume();
			refuse(`${answer.statusCode ?? 502} Refused`);
		});
		call.on("error", () => {
			options.onFailure("socket failed to open");
			refuse("502 Bad Gateway");
		});
		client.once("close", () => call.destroy());
		call.on("upgrade", (answer, host: Socket, first: Buffer) => {
			if (client.destroyed) {
				host.destroy();
				return;
			}
			counts.direct++;
			host.setTimeout(0);
			host.setNoDelay(true);
			(client as Socket).setNoDelay?.(true);
			open.add(host);
			sockets++;
			const lines = [
				"HTTP/1.1 101 Switching Protocols",
				"upgrade: websocket",
				"connection: Upgrade",
				`sec-websocket-accept: ${answer.headers["sec-websocket-accept"]}`,
				`sec-websocket-protocol: ${DIRECT_PROTOCOL}`,
			];
			const extensions = answer.headers["sec-websocket-extensions"];
			if (extensions) lines.push(`sec-websocket-extensions: ${extensions}`);
			client.write(`${lines.join("\r\n")}\r\n\r\n`);
			// Frames pass through untouched, close codes included.
			if (first.length > 0) client.write(first);
			if (head.length > 0) host.write(head);
			host.pipe(client);
			client.pipe(host);
			host.on("error", () => host.destroy());
			host.once("close", () => {
				open.delete(host);
				sockets--;
				client.destroy();
			});
			client.once("close", () => host.destroy());
		});
		call.end();
	});

	await new Promise<void>((resolve, reject) => {
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => {
			server.off("error", reject);
			resolve();
		});
	});
	port = (server.address() as AddressInfo).port;

	const dropAll = () => {
		for (const socket of [...open]) socket.destroy();
		open.clear();
	};
	return {
		port,
		capability,
		counts,
		sockets: () => sockets,
		dropAll,
		close() {
			server.close();
			dropAll();
			agent.destroy();
		},
	};
}
