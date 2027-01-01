import { expect, test } from "bun:test";
import type {
	FleetRecovered,
	FleetRecovery,
	FleetRecoveryAnswer,
	FleetRecoverySession,
} from "shared/types/fleet-recovery";
import { recoveryNotice, rereadAfterMs, withRecovered } from "./recoveryNotice";

const MINUTE = 60_000;
const NOW = 1_000 * MINUTE;
const WS = "ws-garden";

const whole: FleetRecoverySession = {
	isCodex: false,
	can: "yes",
	hasCopy: true,
	hasFiles: true,
	missingMinutes: 0,
	why: null,
	recovered: null,
};
const recovered = (over: Partial<FleetRecovered>): FleetRecovered => ({
	state: "starting",
	mac: "Mac64",
	workspaceId: null,
	why: null,
	...over,
});
const answer = (
	session: Partial<FleetRecoverySession> = {},
	reading: Partial<FleetRecovery> = {},
): FleetRecoveryAnswer => ({
	why: null,
	reading: {
		readAt: NOW,
		goneSince: NOW - 12 * MINUTE,
		whyNot: null,
		sessions: { [WS]: { ...whole, ...session } },
		...reading,
	},
});
const notice = (...args: Parameters<typeof answer>) =>
	recoveryNotice(answer(...args), WS);

test("says nothing while recovery is off, unread, or its Mac isn't silent long enough", () => {
	expect(recoveryNotice(null, WS)).toBeNull();
	expect(recoveryNotice(undefined, WS)).toBeNull();
	expect(notice({}, { goneSince: null })).toBeNull();
	expect(notice({}, { goneSince: NOW - 9 * MINUTE })).toBeNull();
});

test("a whole copy is offered with nothing to warn of", () => {
	expect(notice()).toMatchObject({
		kind: "offer",
		note: null,
		isPartly: false,
	});
	expect(notice({ why: "Its folder couldn't be read." })).toMatchObject({
		note: "Its uncommitted files may be missing.",
		isPartly: false,
	});
});

test("a partial copy says how much is missing before the press", () => {
	const partly = (missingMinutes: number | null, can = "partly" as const) =>
		notice({ can, missingMinutes });
	expect(partly(12)).toMatchObject({
		kind: "offer",
		note: "The last 12 minutes are missing.",
		isPartly: true,
	});
	expect(partly(605)).toMatchObject({ note: "The last 10 hours are missing." });
	expect(partly(4_400)).toMatchObject({ note: "The last 3 days are missing." });
	expect(partly(2)).toMatchObject({ note: "Its last lines may be missing." });
	expect(notice({ can: "unknown", missingMinutes: 40 })).toMatchObject({
		note: "The last 40 minutes may be missing.",
		isPartly: true,
	});
});

test("no button, and why, when it can't continue", () => {
	const note = (...args: Parameters<typeof answer>) => {
		const said = notice(...args);
		return said?.kind === "cannot" ? said.note : said;
	};
	expect(note({ isCodex: true })).toBe(
		"Codex sessions can't continue on another Mac yet.",
	);
	expect(note({ can: "no", hasCopy: false })).toBe(
		"There's no copy to continue from.",
	);
	expect(
		note({
			can: "unknown",
			hasCopy: false,
			why: "Still reading last night's copies. More to come.",
		}),
	).toBe("Still reading last night's copies.");
	expect(note({}, { whyNot: "The claims can't be read." })).toBe(
		"The claims can't be read.",
	);
	expect(note({}, { sessions: {} })).toBe(
		"Fleet's list doesn't have this session.",
	);
	expect(
		recoveryNotice({ reading: null, why: "Couldn't check for a copy." }, WS),
	).toMatchObject({ kind: "cannot", note: "Couldn't check for a copy." });
});

test("a start under way or done shows even when nothing new could start", () => {
	const stopped = { goneSince: null, whyNot: "The claims can't be read." };
	expect(notice({ recovered: recovered({}) }, stopped)).toEqual({
		kind: "starting",
		mac: "Mac64",
	});
	expect(
		notice(
			{ recovered: recovered({ state: "live", workspaceId: "ws-new" }) },
			stopped,
		),
	).toEqual({ kind: "live", mac: "Mac64", workspaceId: "ws-new" });
});

test("a failure or refusal gives its first sentence, and the button again", () => {
	const why = "Its agent didn't start on Mac64. exit 1 from resume.py";
	expect(
		notice({
			can: "partly",
			missingMinutes: 12,
			recovered: recovered({ state: "failed", why }),
		}),
	).toMatchObject({
		kind: "offer",
		note: "Its agent didn't start on Mac64.",
		detail: expect.stringContaining("exit 1 from resume.py"),
		isPartly: true,
	});
	expect(
		notice({
			can: "partly",
			missingMinutes: 12,
			recovered: recovered({ state: "refused", why: "No Mac can take it." }),
		}),
	).toMatchObject({
		note: "No Mac can take it. The last 12 minutes are missing.",
	});
});

test("reads again only while it starts, or when the 10 minutes are up", () => {
	expect(rereadAfterMs(answer(), WS)).toBe(false);
	expect(rereadAfterMs(null, WS)).toBe(false);
	expect(rereadAfterMs(answer({}, { goneSince: null }), WS)).toBe(60_000);
	expect(rereadAfterMs(answer({ recovered: recovered({}) }), WS)).toBe(30_000);
	expect(rereadAfterMs(answer({ recovered: recovered({}) }), "other")).toBe(
		false,
	);
	expect(rereadAfterMs(answer({}, { goneSince: NOW - 7 * MINUTE }), WS)).toBe(
		3 * MINUTE,
	);
	expect(
		rereadAfterMs(answer({}, { goneSince: NOW - 10 * MINUTE + 5 }), WS),
	).toBe(30_000);
});

test("a press shows at once, and only on its own session", () => {
	const pressed = withRecovered(answer(), WS, recovered({ mac: null }));
	expect(recoveryNotice(pressed, WS)).toEqual({ kind: "starting", mac: null });
	const before = answer();
	expect(withRecovered(before, "other", recovered({}))).toBe(before);
});
