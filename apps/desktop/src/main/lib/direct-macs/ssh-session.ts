// Fleet: the `ssh` child behind one direct link.
import { type ChildProcess, execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import type { FarManifest, LinkSession } from "./direct-link";

const SSH = "/usr/bin/ssh";
const ALIAS = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const ORGANIZATION = /^[A-Za-z0-9][A-Za-z0-9-]*$/;
const MAX_LINE_CHARS = 64 * 1024;

export interface SshSessionOptions {
	alias: string;
	organizationId: string;
	/** A 0700 folder of this session's own. Keep it short: macOS caps socket paths at 104. */
	dir: string;
	/** For tests: a stand-in for `/usr/bin/ssh`. */
	ssh?: string;
}

export function isSafeAlias(alias: string): boolean {
	return ALIAS.test(alias);
}

/** Null unless it is this organization's host service on the far Mac's loopback. */
export function parseFarManifest(
	json: string,
	organizationId: string,
): FarManifest | null {
	try {
		const data = JSON.parse(json) as Partial<FarManifest>;
		if (
			typeof data.pid !== "number" ||
			typeof data.endpoint !== "string" ||
			typeof data.authToken !== "string" ||
			data.authToken === "" ||
			data.organizationId !== organizationId
		) {
			return null;
		}
		const endpoint = new URL(data.endpoint);
		if (
			endpoint.protocol !== "http:" ||
			endpoint.hostname !== "127.0.0.1" ||
			!(Number(endpoint.port) > 0)
		) {
			return null;
		}
		return {
			pid: data.pid,
			endpoint: data.endpoint,
			authToken: data.authToken,
			organizationId,
		};
	} catch {
		return null;
	}
}

/**
 * Its stdout carries the far Mac's secret, so nothing here logs it, and a
 * failure is reported by a fixed phrase, never by what `ssh` printed.
 */
export function openSshSession(options: SshSessionOptions): LinkSession {
	const { alias, organizationId, dir, ssh = SSH } = options;
	if (!ALIAS.test(alias)) throw new Error("unusable ssh name");
	if (!ORGANIZATION.test(organizationId)) throw new Error("unusable org id");

	const control = join(dir, "ctl");
	// Tells our answers from anything a login shell prints.
	const mark = randomBytes(12).toString("hex");
	const loop = [
		"while IFS= read -r l; do case $l in",
		`p*) echo "${mark} $l";;`,
		`m*) printf '%s %s ' ${mark} "$l"; tr -d '\\n' < "$HOME/.paradev/host/${organizationId}/manifest.json"; echo;;`,
		"esac; done",
	].join(" ");
	const child: ChildProcess = spawn(
		ssh,
		[
			"-M",
			"-S",
			control,
			"-T",
			"-o",
			"ControlPersist=no",
			"-o",
			"BatchMode=yes",
			"-o",
			"StrictHostKeyChecking=yes",
			"-o",
			"ConnectTimeout=15",
			"-o",
			"ServerAliveInterval=5",
			"-o",
			"ServerAliveCountMax=2",
			"-o",
			"StreamLocalBindUnlink=yes",
			"--",
			alias,
			`exec /bin/sh -c '${loop.replaceAll("'", `'\\''`)}'`,
		],
		{ stdio: ["pipe", "pipe", "ignore"] },
	);

	const waiting = new Map<
		string,
		{ resolve: (rest: string) => void; reject: (error: Error) => void }
	>();
	let asked = 0;
	let forwards = 0;
	let gone = false;
	let buffered = "";

	const exited = new Promise<string>((resolve) => {
		const end = (reason: string) => {
			if (gone) return;
			gone = true;
			for (const { reject } of waiting.values()) reject(new Error(reason));
			waiting.clear();
			rmSync(dir, { recursive: true, force: true });
			resolve(reason);
		};
		child.once("error", () => end("ssh could not start"));
		child.once("exit", () => end("ssh ended"));
	});

	child.stdin?.on("error", () => {});
	child.stdout?.setEncoding("utf8");
	child.stdout?.on("data", (chunk: string) => {
		buffered += chunk;
		let end = buffered.indexOf("\n");
		while (end >= 0) {
			const line = buffered.slice(0, end);
			buffered = buffered.slice(end + 1);
			end = buffered.indexOf("\n");
			const at = line.indexOf(`${mark} `);
			if (at < 0) continue;
			const [, id = "", ...rest] = line.slice(at).split(" ");
			waiting.get(id)?.resolve(rest.join(" "));
			waiting.delete(id);
		}
		if (buffered.length > MAX_LINE_CHARS) buffered = "";
	});

	const ask = (kind: "p" | "m"): Promise<string> =>
		new Promise((resolve, reject) => {
			if (gone) {
				reject(new Error("ssh ended"));
				return;
			}
			const id = `${kind}${++asked}`;
			waiting.set(id, { resolve, reject });
			child.stdin?.write(`${id}\n`);
		});

	return {
		exited,
		async ping() {
			await ask("p");
		},
		async readManifest() {
			const manifest = parseFarManifest(await ask("m"), organizationId);
			if (!manifest) throw new Error("no usable manifest");
			return manifest;
		},
		forward(port) {
			const socketPath = join(dir, `h${++forwards}`);
			return new Promise((resolve, reject) => {
				execFile(
					ssh,
					[
						"-S",
						control,
						"-O",
						"forward",
						"-L",
						`${socketPath}:127.0.0.1:${port}`,
						"--",
						alias,
					],
					{ timeout: 10_000 },
					(error) =>
						error ? reject(new Error("forward failed")) : resolve(socketPath),
				);
			});
		},
		kill() {
			child.stdin?.end();
			child.kill("SIGTERM");
			// A stopped or wedged ssh ignores SIGTERM.
			setTimeout(() => {
				if (!gone) child.kill("SIGKILL");
			}, 2_000).unref();
		},
	};
}
