import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { getHostId } from "@superset/shared/host-info";
import { readFleetHosts } from "./fleet-hosts";

const run = promisify(execFile);
/** Seconds, for a slow link: ssh's greeting alone takes several round trips. */
const CONNECT_TIMEOUT = 15;
/** From the home folder, where ssh's remote shell starts. */
const HOOK = ".claude/hooks/session-stage.py";
/** Where the public Fleet's installer puts it. */
const INSTALLED_HOOK = ".claude/hooks/fleet/session-stage.py";

/** Each workspace's last change, apart from the hook's own state. */
const CHANGES = ".local/state/fleet-priority";

/** `line` in a shell here, or over ssh for another Mac. */
export function onMac(line: string, ssh: string | null): [string, string[]] {
	if (ssh === null) return ["/bin/sh", ["-c", line]];
	return [
		"/usr/bin/ssh",
		[
			"-o",
			"BatchMode=yes",
			"-o",
			`ConnectTimeout=${CONNECT_TIMEOUT}`,
			"--",
			ssh,
			line,
		],
	];
}

/** This Mac's stage hook, from the home folder. */
export function localHook(home = homedir()): string {
	const isInstalled =
		!existsSync(join(home, HOOK)) && existsSync(join(home, INSTALLED_HOOK));
	return isInstalled ? INSTALLED_HOOK : HOOK;
}

/** The stage hook's command here, or over ssh for another Mac. */
export function hookCommand(
	args: readonly string[],
	ssh: string | null,
	home = homedir(),
): [string, string[]] {
	if (ssh === null) {
		return ["/usr/bin/python3", [join(home, localHook(home)), ...args]];
	}
	return onMac(["/usr/bin/python3", HOOK, ...args].join(" "), ssh);
}

/** What a Mac answers for a change older than the last one it saw. */
export const REPLACED = "replaced";

/**
 * Runs a change ($3 on) unless a newer one came first, under the lock on $1.
 * That file holds the newest change's stamp and, once it finished, its answer:
 * a change sent again after a lost connection gets the answer, not a second run.
 */
const NEWEST_SCRIPT = `{ read -r last; read -r answer; } < "$1"
if [ "\${last:-0}" -gt "$2" ]; then echo ${REPLACED}; exit 0; fi
if [ "\${last:-0}" -lt "$2" ]; then echo "$2" > "$1"; answer=; fi
if [ -z "$answer" ]; then
  f=$1; at=$2; shift 2
  answer=$("$@") || exit
  printf "%s\\n" "$at" "$answer" > "$f"
fi
printf "%s\\n" "$answer"`;

/** The shell line that runs `command` as the change stamped `stamp` in `dir`/`key`. */
export function newestLine(
	dir: string,
	key: string,
	stamp: number,
	command: readonly string[],
): string {
	const file = `${dir}/${key}`;
	return `mkdir -p ${dir} && exec /usr/bin/lockf -k ${file} /bin/sh -c '${NEWEST_SCRIPT}' sh ${file} ${stamp} ${command.join(" ")}`;
}

/** The Mac's ssh alias, or null for this one. */
export async function sshAlias(hostId: string): Promise<string | null> {
	if (hostId === getHostId()) return null;
	const host = (await readFleetHosts())[hostId];
	if (!host?.ssh) throw new Error("That Mac isn't in Fleet's list.");
	return host.ssh;
}

/** Runs the hook on the Mac a workspace is on, and gives what it printed. */
export async function runHook(
	hostId: string,
	args: readonly string[],
	timeout: number,
): Promise<string> {
	const [command, commandArgs] = hookCommand(args, await sshAlias(hostId));
	const running = run(command, commandArgs, {
		timeout,
		maxBuffer: 16 * 1024 * 1024,
	});
	// An older hook reads an unknown command's event from stdin, and would wait for it until the timeout.
	running.child.stdin?.end();
	return (await running).stdout;
}

/**
 * `runHook` for a change to `key`. The Mac itself puts changes in order by
 * `stamp`, since a lost connection can't say whether the last one ran. Gives
 * `REPLACED` when a newer one came first.
 */
export async function runHookNewest(
	hostId: string,
	args: readonly string[],
	key: string,
	stamp: number,
	timeout: number,
): Promise<string> {
	const ssh = await sshAlias(hostId);
	const line = newestLine(CHANGES, key, stamp, [
		"/usr/bin/python3",
		ssh === null ? localHook() : HOOK,
		...args,
	]);
	const [command, commandArgs] = onMac(line, ssh);
	const { stdout } = await run(command, commandArgs, {
		timeout,
		cwd: homedir(),
	});
	return stdout;
}
