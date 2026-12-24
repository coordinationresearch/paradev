import { beforeEach, describe, expect, test } from "bun:test";
import {
	DIRECT_HEADER,
	DIRECT_LOST,
	DIRECT_NOT_SENT,
	DIRECT_PROTOCOL,
	type DirectState,
} from "shared/types/direct-macs";
import { createDirectFetch } from "./direct-fetch";
import { createDirectWebSocket } from "./direct-socket";
import { moveTerminals } from "./move-terminals";
import { DirectRoutes, trustRelay } from "./routes";

const RELAY = "https://relay.test";
const HOST = `${RELAY}/hosts/org:mac`;
const JWT = `h.${btoa(JSON.stringify({ sub: "user-1" }))}.s`;
const AUTH = { authorization: `Bearer ${JWT}` };

trustRelay(RELAY);

let now: number;
let calls: { url: string; init?: RequestInit }[];
let toMain: string[];
let reply: (url: string) => Response | Promise<Response>;
let access: number;
let probe: (url: string) => Promise<Response>;
let expire: () => void;
let routes: DirectRoutes;
let directFetch: typeof fetch;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const setState = (state: DirectState) =>
	routes.update({
		enabled: true,
		hostIds: ["mac"],
		routes: [{ routingKey: "org:mac", state, port: 5001, capability: "cap" }],
	});

beforeEach(async () => {
	now = 1_000_000;
	calls = [];
	toMain = [];
	access = 200;
	probe = async () => new Response(null, { status: access });
	const deadlines: AbortController[] = [];
	expire = () => {
		for (const deadline of deadlines.splice(0)) deadline.abort();
	};
	reply = () => new Response("ok");
	const original = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = String(input);
		if (url.endsWith("/_whoowns")) {
			toMain.push(`probe ${url}`);
			return probe(url);
		}
		calls.push({ url, init });
		return reply(url);
	}) as typeof fetch;
	routes = new DirectRoutes({
		fetch: original,
		now: () => now,
		deadline() {
			const deadline = new AbortController();
			deadlines.push(deadline);
			return deadline.signal;
		},
		main: {
			want: (key, user) => toMain.push(`want ${key} ${user}`),
			refuse: (key) => toMain.push(`refuse ${key}`),
			suspect: (key) => toMain.push(`suspect ${key}`),
		},
	});
	directFetch = createDirectFetch(original, routes);
});

/** The link is up and the relay has let this user in. */
async function linked() {
	setState("up");
	await directFetch(`${HOST}/trpc/warm`, { headers: AUTH });
	await settle();
	calls = [];
	toMain = [];
}

describe("fetch", () => {
	test("goes to the gateway without the user's token", async () => {
		await linked();
		await directFetch(`${HOST}/trpc/a?batch=1&token=${JWT}`, {
			method: "POST",
			headers: { ...AUTH, "x-a": "1" },
			body: "{}",
		});
		const [{ url, init }] = calls as [{ url: string; init: RequestInit }];
		expect(url).toBe("http://127.0.0.1:5001/trpc/a?batch=1");
		const headers = new Headers(init.headers);
		expect(headers.get("authorization")).toBeNull();
		expect(headers.get(DIRECT_HEADER)).toBe("cap");
		expect(headers.get("x-a")).toBe("1");
		expect(init.body).toBe("{}");
	});

	test("asks the relay about access before the first direct request", async () => {
		setState("up");
		await directFetch(`${HOST}/trpc/a`, { headers: AUTH });
		expect(calls[0]?.url).toBe(`${HOST}/trpc/a`);
		await settle();
		expect(toMain).toEqual([
			`probe ${RELAY}/hosts/org%3Amac/_whoowns`,
			"want org:mac user-1",
		]);
	});

	test("a user the relay refuses never goes direct", async () => {
		access = 403;
		setState("up");
		await directFetch(`${HOST}/trpc/a`, { headers: AUTH });
		await settle();
		await directFetch(`${HOST}/trpc/a`, { headers: AUTH });
		expect(calls.every(({ url }) => url.startsWith(RELAY))).toBe(true);
		expect(toMain).toContain("refuse org:mac");
	});

	test("another origin is never asked, and never gets the token", async () => {
		setState("up");
		const other = "https://other.test/hosts/org:mac/trpc/a";
		await directFetch(other, { headers: AUTH });
		await settle();
		expect(calls.map(({ url }) => url)).toEqual([other]);
		expect(toMain).toEqual([]);
	});

	test("access is asked again while a Mac is in use, and its loss ends the link", async () => {
		await linked();
		const token = async () => JWT;
		await routes.recheck(token);
		expect(toMain).toEqual([]);
		now += 10 * 60_000;
		await routes.recheck(token);
		// No `want`: renewing alone would keep an unused link open.
		expect(toMain).toEqual([`probe ${RELAY}/hosts/org%3Amac/_whoowns`]);
		now += 15 * 60_000;
		access = 403;
		await routes.recheck(token);
		expect(toMain.at(-1)).toBe("refuse org:mac");
	});

	test("a grant nobody can renew runs out", async () => {
		await linked();
		now += 15 * 60_000;
		access = 502;
		await routes.recheck(async () => JWT);
		expect(toMain).not.toContain("refuse org:mac");
		now += 60_000;
		await routes.recheck(async () => null);
		expect(toMain.at(-1)).toBe("refuse org:mac");
	});

	test.each([
		"the relay",
		"signing in",
	])("a grant ends even when %s never answers", async (silent) => {
		await linked();
		now += 16 * 60_000;
		const never = () => new Promise<never>(() => {});
		if (silent === "the relay") probe = never;
		const asked = routes.recheck(
			silent === "the relay" ? async () => JWT : never,
		);
		await settle();
		expect(toMain).not.toContain("refuse org:mac");
		expire();
		await asked;
		expect(toMain.at(-1)).toBe("refuse org:mac");
		expect(routes.usable("org:mac")).toBe(false);
	});

	test("a failed renewal is tried again before the grant runs out", async () => {
		await linked();
		now += 10 * 60_000;
		access = 502;
		await routes.recheck(async () => JWT);
		expect(routes.usable("org:mac")).toBe(true);
		now += 60_000;
		access = 200;
		await routes.recheck(async () => JWT);
		now += 9 * 60_000;
		expect(routes.usable("org:mac")).toBe(true);
		expect(toMain).not.toContain("refuse org:mac");
	});

	test("one Mac the relay is silent about doesn't delay another's check", async () => {
		const both = (["org:mac", "org:two"] as const).map((routingKey) => ({
			routingKey,
			state: "up" as const,
			port: 5001,
			capability: "cap",
		}));
		routes.update({ enabled: true, hostIds: ["mac", "two"], routes: both });
		for (const { routingKey } of both) {
			await directFetch(`${RELAY}/hosts/${routingKey}/trpc/a`, {
				headers: AUTH,
			});
		}
		await settle();
		toMain = [];
		now += 10 * 60_000;
		probe = (url) =>
			url.includes("mac")
				? new Promise(() => {})
				: Promise.resolve(new Response(null, { status: 403 }));
		const asked = routes.recheck(async () => JWT);
		await settle();
		expect(toMain.at(-1)).toBe("refuse org:two");
		expire();
		await asked;
	});

	test("usable says no without a grant, while distrusted, and off a link", async () => {
		setState("up");
		expect(routes.usable("org:mac")).toBe(false);
		await linked();
		expect(routes.usable("org:mac")).toBe(true);
		routes.distrust("org:mac");
		expect(routes.usable("org:mac")).toBe(false);
		now += 5_000;
		expect(routes.usable("org:mac")).toBe(true);
		setState("suspect");
		expect(routes.usable("org:mac")).toBe(false);
	});

	test("passes everything else through untouched", async () => {
		await linked();
		const init = { headers: AUTH };
		for (const url of [
			`${HOST}/_whoowns-like`,
			`${HOST}/events`,
			`${HOST}/fwd/3000`,
			`${RELAY}/presence?hosts=org:mac`,
			`${RELAY}/hosts/org:unknown/trpc/a`,
			"http://127.0.0.1:48035/trpc/a",
			"https://api.test/api/trpc/a",
		]) {
			await directFetch(url, init);
			expect(calls.at(-1)).toEqual({ url, init });
		}
		await directFetch(`${HOST}/trpc/a`);
		expect(calls.at(-1)?.url).toBe(`${HOST}/trpc/a`);
	});

	test.each([
		"off",
		"connecting",
		"verifying",
		"suspect",
		"down",
	] as const)("uses the relay while the link is %s", async (state) => {
		await linked();
		setState(state);
		await directFetch(`${HOST}/trpc/a`, { headers: AUTH });
		expect(calls[0]?.url).toBe(`${HOST}/trpc/a`);
	});

	// 503: the link is down. 403 and 404: the gateway itself turned it away.
	test.each([
		503, 403, 404,
	])("repeats a not-sent mutation (%d) on the relay exactly once", async (status) => {
		await linked();
		reply = (url) =>
			url.startsWith(RELAY)
				? new Response("relayed")
				: new Response(null, {
						status,
						headers: { [DIRECT_HEADER]: DIRECT_NOT_SENT },
					});
		const init = { method: "POST", headers: AUTH, body: "{}" };
		const response = await directFetch(`${HOST}/trpc/create`, init);
		expect(await response.text()).toBe("relayed");
		expect(calls).toHaveLength(2);
		expect(calls[1]).toEqual({ url: `${HOST}/trpc/create`, init });
	});

	test.each([
		[
			"was lost",
			() =>
				new Response(null, {
					status: 503,
					headers: { [DIRECT_HEADER]: DIRECT_LOST },
				}),
		],
		["broke", () => Promise.reject(new TypeError("Failed to fetch"))],
	])("never repeats a request that %s", async (_name, broken) => {
		await linked();
		reply = broken;
		await expect(
			directFetch(`${HOST}/trpc/create`, { method: "POST", headers: AUTH }),
		).rejects.toThrow("Failed to fetch");
		await settle();
		expect(calls).toHaveLength(1);
		expect(toMain).toContain("suspect org:mac");
		reply = () => new Response("ok");
		await directFetch(`${HOST}/trpc/a`, { headers: AUTH });
		expect(calls[1]?.url).toBe(`${HOST}/trpc/a`);
	});

	test("an abort blames nobody", async () => {
		await linked();
		reply = () => Promise.reject(new DOMException("stop", "AbortError"));
		const signal = AbortSignal.abort();
		await expect(
			directFetch(`${HOST}/trpc/a`, { headers: AUTH, signal }),
		).rejects.toThrow("stop");
		await settle();
		expect(toMain).toEqual([]);
	});

	/** Answers whose bodies stay open until `end` is called. */
	function openBodies() {
		const ends: (() => void)[] = [];
		reply = () =>
			new Response(
				new ReadableStream({
					start(controller) {
						controller.enqueue(new TextEncoder().encode("ok"));
						ends.push(() => controller.close());
					},
				}),
			);
		return ends;
	}
	const ask = () => directFetch(`${HOST}/trpc/a`, { headers: AUTH });
	const lastWasDirect = () => !calls.at(-1)?.url.startsWith(RELAY);

	test("sends the seventh request at once to the relay", async () => {
		await linked();
		const ends = openBodies();
		const answers = await Promise.all(Array.from({ length: 6 }, ask));
		expect(calls.every(({ url }) => !url.startsWith(RELAY))).toBe(true);
		await ask();
		expect(lastWasDirect()).toBe(false);
		ends[0]?.();
		expect(await answers[0]?.text()).toBe("ok");
		await ask();
		expect(lastWasDirect()).toBe(true);
	});

	test("an answer nobody reads gives its connection back", async () => {
		await linked();
		await Promise.all(Array.from({ length: 6 }, ask));
		await settle();
		await ask();
		expect(lastWasDirect()).toBe(true);
	});

	test("a cancelled answer frees one place, not two", async () => {
		await linked();
		openBodies();
		const answers = await Promise.all(Array.from({ length: 6 }, ask));
		await answers[0]?.body?.cancel();
		await settle();
		await ask();
		expect(lastWasDirect()).toBe(true);
		await ask();
		expect(lastWasDirect()).toBe(false);
	});

	test("an answer cut short reaches the caller as an error", async () => {
		await linked();
		reply = () =>
			new Response(
				new ReadableStream({
					start: (controller) => controller.error(new TypeError("cut")),
				}),
			);
		await expect((await ask()).text()).rejects.toThrow("cut");
	});
});

describe("WebSocket", () => {
	class FakeSocket extends EventTarget {
		static readonly OPEN = 1;
		constructor(
			readonly url: string | URL,
			readonly protocols?: string | string[],
		) {
			super();
		}
		close() {
			this.dispatchEvent(new Event("close"));
		}
	}
	const dial = (path: string) => {
		const Direct = createDirectWebSocket(
			FakeSocket as unknown as typeof WebSocket,
			routes,
		);
		const socket = new Direct(`${HOST.replace("https", "wss")}${path}`);
		expect(socket).toBeInstanceOf(FakeSocket);
		expect(Direct.OPEN).toBe(1);
		return socket as unknown as FakeSocket;
	};

	test("dials terminals direct, with the capability out of the URL", async () => {
		await linked();
		const socket = dial(`/terminal/t1?seq=new&token=${JWT}`);
		expect(socket.url).toBe("ws://127.0.0.1:5001/terminal/t1?seq=new");
		expect(socket.protocols).toEqual([DIRECT_PROTOCOL, "cap"]);
	});

	test("leaves what defines online, and big streams, on the relay", async () => {
		await linked();
		for (const path of ["/events", "/browser/x", "/desktop/x", "/fwd/1"]) {
			const socket = dial(`${path}?token=${JWT}`);
			expect(String(socket.url)).toContain("relay.test");
			expect(socket.protocols).toBeUndefined();
		}
	});

	test("a dial that never opened sends the next one to the relay", async () => {
		await linked();
		dial(`/terminal/t1?token=${JWT}`).dispatchEvent(new Event("close"));
		expect(String(dial(`/terminal/t1?token=${JWT}`).url)).toContain(
			"relay.test",
		);
	});

	test("a pane closed while connecting blames nobody", async () => {
		await linked();
		dial(`/terminal/t1?token=${JWT}`).close();
		expect(toMain).toEqual([]);
	});
});

describe("moving terminals", () => {
	function rig() {
		const timers: { ms: number; run: () => void }[] = [];
		const moves: string[] = [];
		const mover = {
			done: true,
			usable: true,
			moveHost(key: string, direct: boolean) {
				moves.push(`${key} ${direct ? "direct" : "relay"}`);
				return mover.done;
			},
		};
		const seen = {
			all: () => routes.all(),
			onUpdate: (listener: () => void) => routes.onUpdate(listener),
			usable: () => mover.usable,
		};
		moveTerminals(seen, mover, (ms, run) => {
			const timer = { ms, run };
			timers.push(timer);
			return () => timers.splice(timers.indexOf(timer), 1);
		});
		return { timers, moves, mover, fire: () => timers.shift()?.run() };
	}

	test("waits ten seconds, then keeps going until all have moved", () => {
		const { timers, moves, mover, fire } = rig();
		setState("up");
		setState("up");
		expect(timers.map(({ ms }) => ms)).toEqual([10_000]);
		mover.done = false;
		fire();
		mover.done = true;
		fire();
		expect(moves).toEqual(["org:mac direct", "org:mac direct"]);
		expect(timers).toEqual([]);
	});

	test("goes back at once when the link drops, but not on a doubt", () => {
		const { moves, timers, fire } = rig();
		setState("up");
		fire();
		setState("suspect");
		expect(moves).toEqual(["org:mac direct"]);
		setState("down");
		expect(moves).toEqual(["org:mac direct", "org:mac relay"]);
		expect(timers).toEqual([]);
	});

	test("waits for this window's own grant", () => {
		const { moves, mover, timers, fire } = rig();
		mover.usable = false;
		setState("up");
		for (let i = 0; i < 3; i++) fire();
		expect(moves).toEqual([]);
		expect(timers.map(({ ms }) => ms)).toEqual([10_000]);
		mover.usable = true;
		fire();
		expect(moves).toEqual(["org:mac direct"]);
		expect(timers).toEqual([]);
	});

	test("terminals left on the relay by a doubt move again", () => {
		const { moves, timers, fire } = rig();
		setState("up");
		fire();
		setState("suspect");
		setState("up");
		expect(timers.map(({ ms }) => ms)).toEqual([10_000]);
		fire();
		expect(moves).toEqual(["org:mac direct", "org:mac direct"]);
	});

	test("a doubt during the wait starts it over", () => {
		const { moves, timers, fire } = rig();
		setState("up");
		setState("suspect");
		expect(timers).toEqual([]);
		setState("up");
		expect(timers.map(({ ms }) => ms)).toEqual([10_000]);
		fire();
		expect(moves).toEqual(["org:mac direct"]);
	});

	test("terminals already moved come back if the link dies mid-move", () => {
		const { moves, mover, fire } = rig();
		setState("up");
		mover.done = false;
		fire();
		setState("suspect");
		mover.done = true;
		setState("down");
		expect(moves).toEqual(["org:mac direct", "org:mac relay"]);
	});

	test("a link that drops within ten seconds moves nothing direct", () => {
		const { moves } = rig();
		setState("up");
		setState("down");
		expect(moves).toEqual(["org:mac relay"]);
	});
});
