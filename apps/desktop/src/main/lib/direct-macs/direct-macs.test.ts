import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LinkSession } from "./direct-link";
import { DirectMacs } from "./direct-macs";

let root: string;
let macs: DirectMacs;
let sessions: { alias: string; killed: boolean }[];
let logged: string[];

const configure = (config: object) =>
	writeFileSync(join(root, "config.json"), JSON.stringify(config));
const state = () => readFileSync(join(root, "state.json"), "utf8");
const isUp = async () => {
	for (let i = 0; i < 200; i++) {
		const [route] = macs.table().routes;
		if (route?.state === "up" && route.port) return route;
		await new Promise((resolve) => setTimeout(resolve, 5));
	}
	throw new Error("never came up");
};

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "pfd-"));
	sessions = [];
	logged = [];
	configure({ enabled: true });
	const host = (ssh: string | null) => ({
		name: "Mac",
		symbol: null,
		ssh,
		key: "Mac",
		takes: null,
	});
	macs = new DirectMacs({
		configPath: join(root, "config.json"),
		statePath: join(root, "state.json"),
		socketRoot: join(root, "s"),
		ownHostId: "own",
		origins: new Set(["null"]),
		readHosts: async () => ({
			own: host("own"),
			mac: host("mac64"),
			unsafe: host("-oProxyCommand=x"),
			nameless: host(null),
		}),
		openSession({ alias }): LinkSession {
			const session = { alias, killed: false };
			sessions.push(session);
			return {
				ping: async () => {},
				readManifest: async () => ({
					pid: 7,
					endpoint: "http://127.0.0.1:1",
					authToken: "far-secret",
					organizationId: "org",
				}),
				forward: async () => join(root, "h1"),
				kill: () => {
					session.killed = true;
				},
				exited: new Promise(() => {}),
			};
		},
		probe: { pid: async () => 7, hostId: async () => "mac" },
		log: (message) => logged.push(message),
		loopDelayMs: () => 1,
	});
	await macs.reload();
});
afterEach(() => {
	macs.stopAll("test over");
	configure({ enabled: false });
	void macs.reload();
	rmSync(root, { recursive: true, force: true });
});

test("links only other Macs in the list with a usable ssh name", () => {
	expect(macs.table().hostIds).toEqual(["mac"]);
	for (const id of ["own", "unsafe", "nameless", "unknown", "constructor"]) {
		macs.want(`org:${id}`, "user");
	}
	expect(sessions).toEqual([]);
});

test("turning it off, or excepting a Mac, ends its link", async () => {
	macs.want("org:mac", "user");
	await isUp();
	configure({ enabled: true, except: ["mac"] });
	await macs.reload();
	expect(sessions[0]?.killed).toBe(true);
	expect(macs.table()).toEqual({ enabled: true, hostIds: [], routes: [] });
	configure({ enabled: false });
	await macs.reload();
	macs.want("org:mac", "user");
	expect(macs.table().enabled).toBe(false);
	expect(sessions).toHaveLength(1);
});

test("another account gets a new link and a new capability", async () => {
	macs.want("org:mac", "user");
	const first = await isUp();
	macs.want("org:mac", "someone-else");
	const second = await isUp();
	expect(sessions[0]?.killed).toBe(true);
	expect(second.capability).not.toBe(first.capability);
});

test("the relay's refusal ends the link", async () => {
	macs.want("org:mac", "user");
	await isUp();
	macs.refuse("org:mac");
	expect(sessions[0]?.killed).toBe(true);
	expect(macs.table().routes).toEqual([]);
});

test("the state file and the log show the path and no secret", async () => {
	macs.want("org:mac", "user");
	const { capability } = await isUp();
	expect(JSON.parse(state()).macs[0]).toMatchObject({
		name: "Mac",
		path: "direct",
		state: "up",
	});
	for (const text of [state(), logged.join("\n")]) {
		expect(text).not.toContain("far-secret");
		expect(text).not.toContain(capability ?? "none");
	}
});
