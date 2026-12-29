import { describe, expect, test } from "bun:test";
import {
	createFleetRecovery,
	mergePress,
	parseRecoveryStart,
	parseRecoveryStatus,
	type Said,
} from "./recover-session";

const said = (stdout: unknown, over: Partial<Said> = {}): Said => ({
	stdout: typeof stdout === "string" ? stdout : `${JSON.stringify(stdout)}\n`,
	stderr: "",
	isTimedOut: false,
	...over,
});

const row = {
	workspace: "ws-garden",
	name: "Garden planner",
	project: "Garden",
	agent: "claude",
	conversation: "c-1",
	stage: "quick",
	last_said: 1_798_000_000,
	copies: { conversation: 1_797_999_280, files: null },
	missing_minutes: 12,
	can: "partly",
	why: "Its last copy is 12 minutes older than its last line.",
	old_copy_stops: false,
	recovered: null as Record<string, unknown> | null,
};
const status = {
	mac: "Studio32",
	host: "host-1",
	gone_since: 1_798_000_000.5,
	may_start: true,
	why_not: null as string | null,
	sessions: [row],
};
const claim = {
	state: "starting",
	mac: "Mac64",
	workspace: null as string | null,
	link: null,
	why: null as string | null,
	newer: null,
};

describe("recover status", () => {
	test("gives each session's copy, with times in ms", () => {
		expect(parseRecoveryStatus(said(status), 5)).toEqual({
			readAt: 5,
			goneSince: 1_798_000_000_500,
			whyNot: null,
			sessions: {
				"ws-garden": {
					isCodex: false,
					can: "partly",
					hasCopy: true,
					hasFiles: false,
					missingMinutes: 12,
					why: row.why,
					recovered: null,
				},
			},
		});
	});

	test("gives the claim's state, with a returned Mac's as live", () => {
		const state = (over: Partial<typeof claim>) =>
			parseRecoveryStatus(
				said({
					...status,
					sessions: [{ ...row, recovered: { ...claim, ...over } }],
				}),
				0,
			).sessions["ws-garden"]?.recovered;
		expect(state({})).toEqual({
			state: "starting",
			mac: "Mac64",
			workspaceId: null,
			why: null,
		});
		expect(state({ state: "returned", workspace: "ws-new" })).toMatchObject({
			state: "live",
			workspaceId: "ws-new",
		});
	});

	test("an answer it can't read is a failure, with the command's reason if it gave one", () => {
		const fail = (over: Partial<Said>) => () =>
			parseRecoveryStatus(said("", over), 0);
		expect(fail({ stderr: "Orchard is rented.\n" })).toThrow(
			"Orchard is rented.",
		);
		const unread = "Couldn't check for a copy.";
		expect(fail({ stderr: "Traceback:\nKeyError: 'x'" })).toThrow(unread);
		expect(fail({ stdout: '{"mac": "Stu' })).toThrow(unread);
		expect(fail({ stdout: '{"mac": "Studio32", "sessions": []}' })).toThrow(
			unread,
		);
		expect(fail({ stdout: JSON.stringify(status), isTimedOut: true })).toThrow(
			unread,
		);
	});
});

describe("recover start", () => {
	test("started, already live, and being started by another run", () => {
		const start = (state: string) =>
			parseRecoveryStart(said({ state, mac: "Mac64", why: "It's going." }));
		expect(start("starting")).toMatchObject({ state: "starting", why: null });
		expect(start("busy")).toMatchObject({ state: "starting", mac: "Mac64" });
		expect(start("live")).toMatchObject({ state: "live", mac: "Mac64" });
	});

	test("anything else is a refusal with a reason", () => {
		const why = (...args: Parameters<typeof said>) => {
			const answer = parseRecoveryStart(said(...args));
			expect(answer.state).toBe("refused");
			return answer.why;
		};
		expect(
			why({ state: "refused", mac: null, why: "No Mac can take it." }),
		).toBe("No Mac can take it.");
		expect(why("", { stderr: "This Mac isn't in hosts.json.\n" })).toBe(
			"This Mac isn't in hosts.json.",
		);
	});

	test("one that may have begun leaves the last word to the next reading", () => {
		const unsure = parseRecoveryStart(said("", { isTimedOut: true }));
		expect(unsure).toMatchObject({ state: "failed" });
		expect(unsure.why).toContain("too long");
		expect(parseRecoveryStart(said("half a li"))).toMatchObject({
			state: "failed",
			why: "It didn't say whether it began.",
		});
		const press = { answer: unsure, endedAt: 100 };
		const claim = { ...unsure, why: "Its agent didn't start." };
		expect(mergePress(claim, press, 150, 0)).toBe(claim);
	});
});

test("a press outlives a reading that began before it ended", () => {
	const recovered = (state: "starting" | "live" | "failed" | "refused") => ({
		state,
		mac: null,
		workspaceId: null,
		why: null,
	});
	const starting = { answer: recovered("starting"), endedAt: 100 };
	expect(mergePress(null, { ...starting, endedAt: null }, 50, 0)?.state).toBe(
		"starting",
	);
	expect(mergePress(null, starting, 50, 0)?.state).toBe("starting");
	expect(mergePress(null, starting, 150, 0)).toBeNull();
	const refused = { answer: recovered("refused"), endedAt: 100 };
	expect(mergePress(null, refused, 150, 0)?.state).toBe("refused");
	expect(mergePress(recovered("live"), refused, 150, 0)?.state).toBe("live");
	expect(mergePress(null, refused, 900, 500)).toBeNull();
});

describe("the reads and presses", () => {
	const setUp = (answers: (args: readonly string[]) => Promise<Said>) => {
		const ran: string[] = [];
		const clock = { now: 1_000, isOn: true };
		const recovery = createFleetRecovery({
			runRecover: (args) => {
				ran.push(args.join(" "));
				return answers(args);
			},
			isOn: () => clock.isOn,
			macName: async (hostId) => (hostId === "host-1" ? "Studio32" : null),
			now: () => clock.now,
		});
		return { ran, clock, recovery };
	};

	test("nothing runs while the switch is off, or for a Mac Fleet doesn't know", async () => {
		const { ran, clock, recovery } = setUp(async () => said(status));
		expect(await recovery.read("host-2")).toBeNull();
		clock.isOn = false;
		expect(await recovery.read("host-1")).toBeNull();
		expect((await recovery.start("ws-garden", false)).state).toBe("refused");
		expect(ran).toEqual([]);
	});

	test("two presses start it once, and a reading meanwhile says so", async () => {
		let finish = (_: Said) => {};
		const { ran, recovery } = setUp((args) =>
			args[0] === "status"
				? Promise.resolve(said(status))
				: new Promise((resolve) => {
						finish = resolve;
					}),
		);
		const first = recovery.start("ws-garden", true);
		const second = recovery.start("ws-garden", true);
		const during = await recovery.read("host-1");
		expect(during?.reading?.sessions["ws-garden"]?.recovered?.state).toBe(
			"starting",
		);
		finish(said({ state: "starting", mac: "Mac64", why: null }));
		expect(await first).toEqual(await second);
		expect(ran).toEqual([
			"start --workspace ws-garden --unfenced --partly --json",
			"status --mac Studio32 --json",
		]);
	});

	test("a failed reading keeps the last good one for 10 minutes", async () => {
		let answer = said(status);
		const { clock, recovery } = setUp(async () => answer);
		await recovery.read("host-1");
		answer = said("");
		clock.now += 60_000;
		expect((await recovery.read("host-1"))?.reading?.readAt).toBe(1_000);
		clock.now += 600_000;
		expect(await recovery.read("host-1")).toEqual({
			reading: null,
			why: "Couldn't check for a copy.",
		});
	});

	test("a slow older read doesn't replace a newer one", async () => {
		const ends: ((said: Said) => void)[] = [];
		const { clock, recovery } = setUp(
			() => new Promise((resolve) => ends.push(resolve)),
		);
		const older = recovery.read("host-1");
		await Promise.resolve();
		clock.now = 2_000;
		const newer = recovery.read("host-1");
		await Promise.resolve();
		ends[1]?.(said({ ...status, sessions: [] }));
		await newer;
		clock.now = 3_000;
		ends[0]?.(said(status));
		expect((await older)?.reading?.sessions).toEqual({});
	});

	test("only an ID reaches the command", () => {
		const { recovery } = setUp(async () => said(""));
		for (const id of ["--to", "a b", ""])
			expect(() => recovery.start(id, false)).toThrow();
	});
});
