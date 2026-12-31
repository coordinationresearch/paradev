import { afterAll, describe, expect, test } from "bun:test";
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hookCommand, newestLine, REPLACED } from "./run-hook";
import {
	parsePriorityResult,
	priorityArgs,
	priorityFailure,
	untilConfirmed,
} from "./set-priority";

const request = {
	workspaceId: "ab-12",
	hostId: "host",
	level: "urgent",
} as const;

describe("priorityArgs", () => {
	test("runs the hook here, or over ssh on another Mac", () => {
		const [here, hereArgs] = hookCommand(priorityArgs(request), null);
		expect(here).toBe("/usr/bin/python3");
		expect(hereArgs.slice(1)).toEqual([
			"priority",
			"urgent",
			"--workspace",
			"ab-12",
			"--json",
		]);
		const [there, thereArgs] = hookCommand(priorityArgs(request), "studio");
		expect(there).toBe("/usr/bin/ssh");
		expect(thereArgs.slice(-2)).toEqual([
			"studio",
			"/usr/bin/python3 .claude/hooks/session-stage.py priority urgent --workspace ab-12 --json",
		]);
	});

	test("refuses an id the remote shell would read as more than a word", () => {
		expect(() =>
			priorityArgs({ ...request, workspaceId: "a; rm x" }),
		).toThrow();
	});
});

describe("parsePriorityResult", () => {
	test("takes the name and folder the hook wrote", () => {
		const output =
			'{"ws": "ab-12", "priority": "urgent", "name": "🚨 👀 🐦 Post", "tags": "📌 Pinned"}\n';
		expect(parsePriorityResult(output, request)).toEqual({
			name: "🚨 👀 🐦 Post",
			tags: ["📌 Pinned"],
		});
	});

	test("silence, or another level, is a failure", () => {
		expect(() => parsePriorityResult("", request)).toThrow();
		expect(() =>
			parsePriorityResult(
				'{"ws": "ab-12", "priority": null, "name": "Post", "tags": ""}',
				request,
			),
		).toThrow();
	});
});

const sshError = (stderr: string) =>
	Object.assign(new Error("Command failed: /usr/bin/ssh"), {
		code: 255,
		stderr,
	});
const timedOut = sshError(
	"Connection timed out during banner exchange\nConnection to UNKNOWN port 65535 timed out\n",
);
const dropped = sshError("client_loop: send disconnect: Broken pipe\n");
const refused = sshError("me@studio: Permission denied (publickey).");
const hookError = Object.assign(new Error("Command failed"), {
	code: 1,
	stderr: "priority urgent failed: Permission denied: names.json\n",
});
const killed = Object.assign(new Error("Command failed: /usr/bin/ssh"), {
	code: null,
	killed: true,
	stderr: "",
});

/** A clock that only `wait` moves. */
function fakeClock() {
	let at = 0;
	return {
		now: () => at,
		wait: async (ms: number) => {
			at += ms;
		},
	};
}

describe("untilConfirmed", () => {
	test("tries again until the Mac confirms, even after a dropped run", async () => {
		const failures = [timedOut, dropped, killed];
		const attempt = async () => {
			const failure = failures.shift();
			if (failure) throw failure;
			return "written";
		};
		const { signal } = new AbortController();
		expect(await untilConfirmed(attempt, signal, fakeClock())).toBe("written");
	});

	test("five minutes in all, the last try included", async () => {
		const clock = fakeClock();
		const attempt = async (timeout: number) => {
			await clock.wait(Math.min(timeout, 45_000));
			throw timedOut;
		};
		const { signal } = new AbortController();
		await expect(untilConfirmed(attempt, signal, clock)).rejects.toBe(timedOut);
		expect(clock.now()).toBeGreaterThan(4 * 60_000);
		expect(clock.now()).toBeLessThanOrEqual(5 * 60_000);
	});

	test("the hook's own failure, or a refused key, isn't retried", async () => {
		for (const error of [hookError, refused]) {
			let tries = 0;
			const attempt = async () => {
				tries += 1;
				throw error;
			};
			const { signal } = new AbortController();
			await expect(untilConfirmed(attempt, signal, fakeClock())).rejects.toBe(
				error,
			);
			expect(tries).toBe(1);
		}
	});

	test("a newer change ends the pause at once, without another try", async () => {
		const controller = new AbortController();
		let tries = 0;
		const attempt = async () => {
			tries += 1;
			setTimeout(() => controller.abort(), 5);
			throw timedOut;
		};
		const started = Date.now();
		expect(await untilConfirmed(attempt, controller.signal)).toBeNull();
		expect(tries).toBe(1);
		expect(Date.now() - started).toBeLessThan(1_500);
	});

	test("an answer to a replaced change no longer counts", async () => {
		const controller = new AbortController();
		const attempt = async () => {
			controller.abort();
			return "written";
		};
		expect(await untilConfirmed(attempt, controller.signal)).toBeNull();
	});
});

describe("priorityFailure", () => {
	const said = (error: unknown) => priorityFailure(error, "Studio32").message;

	test("names the Mac, never ssh's placeholder address", () => {
		for (const error of [timedOut, dropped, killed]) {
			expect(said(error)).toStartWith("Studio32 didn't answer");
			expect(said(error)).not.toContain("UNKNOWN");
		}
		expect(said(refused)).toBe(
			"This Mac couldn't sign in to Studio32 over ssh.",
		);
	});

	test("keeps the hook's own reason, even one ssh would also give", () => {
		expect(said(hookError)).toBe(
			"priority urgent failed: Permission denied: names.json",
		);
	});
});

describe("newestLine", () => {
	const dir = mkdtempSync(join(tmpdir(), "fleet-priority-"));
	afterAll(() => rmSync(dir, { recursive: true }));
	let key = 0;
	/** A workspace of its own, whose hook logs its name and prints it back. */
	function workspace() {
		key += 1;
		const file = `ws-${key}`;
		const log = join(dir, `${file}.log`);
		writeFileSync(log, "");
		const running = join(dir, `${file}.running`);
		const hook = join(dir, `${file}.sh`);
		writeFileSync(
			hook,
			`touch ${running}; sleep "$2"; echo "$1" >> ${log}; [ "$3" = fail ] && { echo no such workspace >&2; exit 1; }; printf '%s\\n' '{"name": "🚨 a\\\\b '"$1"'"}'`,
		);
		return {
			untilRunning: async () => {
				while (!existsSync(running)) await Bun.sleep(10);
			},
			log: () => readFileSync(log, "utf8").split("\n").filter(Boolean),
			send: async (stamp: number, name: string, wait = "0", end = "ok") => {
				const line = newestLine(`${dir}/state`, file, stamp, [
					"/bin/sh",
					hook,
					name,
					wait,
					end,
				]);
				const child = Bun.spawn(["/bin/zsh", "-fc", line], {
					stdout: "pipe",
					stderr: "pipe",
				});
				const [out, err] = await Promise.all([
					new Response(child.stdout).text(),
					new Response(child.stderr).text(),
				]);
				return { out: out.trim(), err: err.trim(), code: await child.exited };
			},
		};
	}

	test("an older change that arrives late doesn't run", async () => {
		const { send, log } = workspace();
		await send(2, "new");
		expect((await send(1, "old")).out).toBe(REPLACED);
		expect(log()).toEqual(["new"]);
	});

	test("a newer change waits for an older one still running", async () => {
		const { send, log, untilRunning } = workspace();
		const old = send(1, "old", "0.5");
		await untilRunning();
		await Promise.all([old, send(2, "new")]);
		expect(log()).toEqual(["old", "new"]);
	});

	test("a change sent again gets the same answer without a second run", async () => {
		const { send, log } = workspace();
		const first = await send(1, "once");
		expect(first).toMatchObject({ out: '{"name": "🚨 a\\\\b once"}', code: 0 });
		expect(await send(1, "once")).toEqual(first);
		expect(log()).toEqual(["once"]);
	});

	test("a failure passes through, may be sent again, and still outranks", async () => {
		const { send, log } = workspace();
		expect(await send(2, "bad", "0", "fail")).toEqual({
			out: "",
			err: "no such workspace",
			code: 1,
		});
		expect((await send(1, "old")).out).toBe(REPLACED);
		expect((await send(2, "again")).code).toBe(0);
		expect(log()).toEqual(["bad", "again"]);
	});
});
