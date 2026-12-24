import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { sweepSocketRoot } from "./direct-macs";
import {
	isSafeAlias,
	openSshSession,
	parseFarManifest,
	type SshSessionOptions,
} from "./ssh-session";

const MANIFEST = {
	pid: 7,
	endpoint: "http://127.0.0.1:48035",
	authToken: "do-not-log-me",
	startedAt: 1,
	organizationId: "org-1",
};
const roots: string[] = [];
let ssh: string;

/**
 * A stand-in for ssh: records its arguments and runs the remote command here.
 * One file for every test, run once first: macOS scans a new executable, which
 * takes seconds on a busy Mac.
 */
beforeAll(() => {
	ssh = join(mkdtempSync(join(tmpdir(), "pfd-")), "ssh");
	writeFileSync(
		ssh,
		[
			"#!/bin/sh",
			'[ "$1" = "-M" ] && control=$3 || control=$2',
			'root=$(dirname "$(dirname "$control")")',
			'[ -d "$root/home" ] || exit 0',
			'echo "$*" >> "$root/args"',
			'[ "$3" = "-O" ] && exit 0',
			'echo "Welcome to p1 m1"',
			"for last; do :; done",
			'HOME="$root/home" exec /bin/sh -c "$last"',
			"",
		].join("\n"),
	);
	chmodSync(ssh, 0o755);
	spawnSync(ssh, ["-S", "/none/none", "-O"]);
}, 60_000);
afterAll(() => rmSync(dirname(ssh), { recursive: true }));
afterEach(() => {
	for (const root of roots.splice(0)) rmSync(root, { recursive: true });
});

function fakeSsh(): SshSessionOptions & { args: string } {
	const root = mkdtempSync(join(tmpdir(), "pfd-"));
	roots.push(root);
	const home = join(root, "home/.paradev/host/org-1");
	mkdirSync(home, { recursive: true });
	writeFileSync(join(home, "manifest.json"), JSON.stringify(MANIFEST, null, 2));
	const dir = join(root, "link");
	mkdirSync(dir);
	return {
		alias: "mac64",
		organizationId: "org-1",
		dir,
		ssh,
		args: join(root, "args"),
	};
}

test("reads the manifest past whatever a login shell prints", async () => {
	const session = openSshSession(fakeSsh());
	await session.ping();
	expect(await session.readManifest()).toMatchObject({
		pid: 7,
		authToken: "do-not-log-me",
	});
	session.kill();
	await session.exited;
});

test("ending it ends the child, fails what was waiting and removes its folder", async () => {
	const options = fakeSsh();
	const session = openSshSession(options);
	await session.ping();
	session.kill();
	expect(await session.exited).toBe("ssh ended");
	expect(existsSync(options.dir)).toBe(false);
	await expect(session.ping()).rejects.toThrow("ssh ended");
});

test("puts no secret in an argument", async () => {
	const options = fakeSsh();
	const session = openSshSession(options);
	await session.readManifest();
	await session.forward(48035);
	session.kill();
	await session.exited;
	const args = readFileSync(options.args, "utf8");
	expect(args).toContain("127.0.0.1:48035");
	expect(args).not.toContain("do-not-log-me");
});

test("takes only this org's host on the far loopback", () => {
	const parse = (change: object) =>
		parseFarManifest(JSON.stringify({ ...MANIFEST, ...change }), "org-1");
	expect(parse({})).not.toBeNull();
	expect(parse({ organizationId: "org-2" })).toBeNull();
	expect(parse({ endpoint: "http://10.0.0.4:48035" })).toBeNull();
	expect(parse({ endpoint: "http://127.0.0.1" })).toBeNull();
	expect(parse({ authToken: "" })).toBeNull();
	expect(parseFarManifest("not json", "org-1")).toBeNull();
});

test("refuses names ssh would read as something else", () => {
	expect(isSafeAlias("my-mac")).toBe(true);
	for (const alias of ["-oProxyCommand=x", "a b", "a;b", "", "$(x)"]) {
		expect(isSafeAlias(alias)).toBe(false);
	}
	expect(() => openSshSession({ ...fakeSsh(), alias: "-V" })).toThrow();
	expect(() =>
		openSshSession({ ...fakeSsh(), organizationId: "../x" }),
	).toThrow();
});

test("sweeps the folders of apps that are gone and keeps a running one's", () => {
	const root = mkdtempSync(join(tmpdir(), "pfd-"));
	roots.push(root);
	mkdirSync(join(root, "999999999"));
	mkdirSync(join(root, String(process.pid)));
	sweepSocketRoot(root);
	expect(existsSync(join(root, "999999999"))).toBe(false);
	expect(existsSync(join(root, String(process.pid)))).toBe(true);
});
