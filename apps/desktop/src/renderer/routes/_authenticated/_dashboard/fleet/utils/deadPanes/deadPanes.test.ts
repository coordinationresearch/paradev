import { describe, expect, test } from "bun:test";
import {
	HELD_UNCOVERED_POLL_MS,
	HELD_WAITING_POLL_MS,
	type HostLive,
	heldPollMs,
	isTerminalGone,
	nextReading,
	paneHold,
	panesToClose,
	type Reading,
	type TerminalPaneRef,
} from "./deadPanes";

const S = 1000;
const RULES = { deadGraceMs: 90 * S, hostSettleMs: 300 * S };
/** The connection opened at 0; readings from 300 s on count. */
const SETTLED = 300 * S;

function reading(at: number, ids: string[], connectedAt = 0): Reading {
	return {
		at,
		ids: new Set(ids),
		connectedAt,
		dropped: false,
		suspect: false,
	};
}

function host(
	readings: Reading[],
	{
		listed = [],
		exits = {},
		connectedAt = 0,
	}: {
		listed?: string[];
		exits?: Record<string, number>;
		connectedAt?: number | null;
	} = {},
): HostLive {
	return {
		readings,
		listed: new Set([...listed, ...readings.flatMap((r) => [...r.ids])]),
		exits: new Map(Object.entries(exits)),
		connectedAt,
	};
}

const pane = (over: Partial<TerminalPaneRef> = {}): TerminalPaneRef => ({
	workspaceId: "w",
	hostId: "h",
	paneId: "p",
	terminalId: "t",
	saved: true,
	...over,
});

function closes(
	live: HostLive,
	panes: TerminalPaneRef[] = [pane()],
	lookedAt: string[] = [],
): string[] {
	return panesToClose({
		panes,
		hosts: new Map([["h", live]]),
		lookedAt: new Set(lookedAt),
		rules: RULES,
	}).map((p) => p.paneId);
}

describe("held: a saved pane attaches only on a reading taken after it mounted", () => {
	const mountedAt = 10 * S;

	test("a reading from before the mount isn't enough: it waits", () => {
		expect(
			paneHold({
				terminalId: "t",
				saved: true,
				warm: false,
				mountedAt,
				readings: [reading(5 * S, ["t"])],
			}),
		).toBe("waiting");
	});

	test("with no reading it keeps waiting, however long: no timeout attaches it", () => {
		expect(
			paneHold({
				terminalId: "t",
				saved: true,
				warm: false,
				mountedAt,
				readings: [],
			}),
		).toBe("waiting");
	});

	test("a fresh reading that lists it attaches", () => {
		expect(
			paneHold({
				terminalId: "t",
				saved: true,
				warm: false,
				mountedAt,
				readings: [reading(11 * S, ["t"])],
			}),
		).toBe("attach");
	});

	test("a fresh reading that misses it holds it as ended, and a later one that lists it attaches", () => {
		const args = { terminalId: "t", saved: true, warm: false, mountedAt };
		expect(paneHold({ ...args, readings: [reading(11 * S, [])] })).toBe(
			"ended",
		);
		expect(
			paneHold({
				...args,
				readings: [reading(11 * S, []), reading(70 * S, ["t"])],
			}),
		).toBe("attach");
	});

	test("a pane made since the workspace opened, or already attached in this window, attaches at once", () => {
		const base = { terminalId: "t", mountedAt, readings: [] };
		expect(paneHold({ ...base, saved: false, warm: false })).toBe("attach");
		expect(paneHold({ ...base, saved: true, warm: true })).toBe("attach");
	});
});

describe("closed: two counting misses at least the grace apart", () => {
	test("two misses 90 s apart after the host settled close it", () => {
		expect(
			closes(host([reading(SETTLED, []), reading(SETTLED + 90 * S, [])])),
		).toEqual(["p"]);
	});

	test("two misses closer than the grace keep it", () => {
		expect(
			closes(host([reading(SETTLED, []), reading(SETTLED + 60 * S, [])])),
		).toEqual([]);
	});

	test("one miss keeps it", () => {
		expect(closes(host([reading(SETTLED + 500 * S, [])]))).toEqual([]);
	});

	test("misses within the settle time of the connection opening don't count", () => {
		expect(closes(host([reading(10 * S, []), reading(200 * S, [])]))).toEqual(
			[],
		);
		expect(
			closes(
				host([reading(10 * S, []), reading(200 * S, []), reading(SETTLED, [])]),
			),
		).toEqual([]);
	});

	test("misses from an earlier connection don't carry into a new one", () => {
		const reconnectedAt = SETTLED + 100 * S;
		const before = [
			reading(SETTLED, []),
			reading(reconnectedAt + 10 * S, [], reconnectedAt),
			reading(reconnectedAt + 300 * S, [], reconnectedAt),
		];
		const now = { connectedAt: reconnectedAt };
		expect(closes(host(before, now))).toEqual([]);
		const more = reading(reconnectedAt + 390 * S, [], reconnectedAt);
		expect(closes(host([...before, more], now))).toEqual(["p"]);
	});

	test("a reconnect before its first reading leaves the old connection's misses uncounted", () => {
		const misses = [reading(SETTLED, []), reading(SETTLED + 90 * S, [])];
		expect(closes(host(misses))).toEqual(["p"]);
		expect(closes(host(misses, { connectedAt: SETTLED + 100 * S }))).toEqual(
			[],
		);
		expect(closes(host(misses, { connectedAt: null }))).toEqual([]);
	});

	test("a reading that lists it starts the count over", () => {
		expect(
			closes(
				host([
					reading(SETTLED, []),
					reading(SETTLED + 60 * S, ["t"]),
					reading(SETTLED + 120 * S, []),
				]),
			),
		).toEqual([]);
	});

	test("a host with no reading closes nothing", () => {
		expect(closes(host([]))).toEqual([]);
		expect(
			panesToClose({
				panes: [pane({ hostId: "other" })],
				hosts: new Map(),
				lookedAt: new Set(),
				rules: RULES,
			}),
		).toEqual([]);
	});
});

describe("closed: an announced exit", () => {
	test("closes once a reading after it misses the terminal, settled or not", () => {
		expect(
			closes(host([reading(20 * S, [])], { exits: { t: 19 * S } })),
		).toEqual(["p"]);
	});

	test("waits for that reading", () => {
		expect(
			closes(host([reading(10 * S, ["t"])], { exits: { t: 19 * S } })),
		).toEqual([]);
	});

	test("closes nothing when the terminal is listed again after it (a shell respawned under the old id)", () => {
		expect(
			closes(host([reading(20 * S, ["t"])], { exits: { t: 19 * S } })),
		).toEqual([]);
	});

	test("a reading after the exit that lists the terminal voids the exit, however many misses follow", () => {
		const relisted = host(
			[
				reading(20 * S, ["t"]),
				{ ...reading(30 * S, []), dropped: true, suspect: true },
			],
			{ exits: { t: 10 * S } },
		);
		expect(closes(relisted)).toEqual([]);
	});

	test("a suspect or disconnected reading after the exit doesn't decide it", () => {
		const suspect = { ...reading(20 * S, []), dropped: true, suspect: true };
		expect(closes(host([suspect], { exits: { t: 19 * S } }))).toEqual([]);
		const offline = { ...reading(20 * S, []), connectedAt: null };
		expect(closes(host([offline], { exits: { t: 19 * S } }))).toEqual([]);
	});

	test("closes a new pane whose terminal no reading ever listed", () => {
		expect(
			closes(host([reading(20 * S, [])], { exits: { t: 19 * S } }), [
				pane({ saved: false }),
			]),
		).toEqual(["p"]);
	});
});

describe("closed: daemon outage guards", () => {
	test("a reading with under half the previous count on the same connection is suspect, and so is the next", () => {
		const full = reading(SETTLED, ["a", "b", "c", "t"]);
		const drop = nextReading({
			previous: full,
			ids: new Set(["a"]),
			at: SETTLED + 60 * S,
			connectedAt: 0,
		});
		const after = nextReading({
			previous: drop,
			ids: new Set(["a"]),
			at: SETTLED + 120 * S,
			connectedAt: 0,
		});
		const third = nextReading({
			previous: after,
			ids: new Set(["a"]),
			at: SETTLED + 180 * S,
			connectedAt: 0,
		});
		expect([drop.suspect, after.suspect, third.suspect]).toEqual([
			true,
			true,
			false,
		]);
		expect(closes(host([full, drop, after]))).toEqual([]);
		expect(closes(host([full, drop, after, third]))).toEqual([]);
	});

	test("a drop across a reconnect is not suspect: the settle time covers it", () => {
		const full = reading(SETTLED, ["a", "b", "c"], 0);
		const next = nextReading({
			previous: full,
			ids: new Set(["a"]),
			at: SETTLED + 10 * S,
			connectedAt: SETTLED + 5 * S,
		});
		expect(next.suspect).toBe(false);
	});
});

describe("left alone", () => {
	test("the pane the user is looking at stays, even after its exit", () => {
		const live = host([reading(SETTLED, []), reading(SETTLED + 90 * S, [])], {
			exits: { t: SETTLED - S },
		});
		expect(closes(live, [pane()], ["p"])).toEqual([]);
		expect(closes(live, [pane()], [])).toEqual(["p"]);
	});

	test("a new pane is exempt from misses until a reading lists its terminal", () => {
		const misses = [reading(SETTLED, []), reading(SETTLED + 90 * S, [])];
		expect(closes(host(misses), [pane({ saved: false })])).toEqual([]);
		expect(
			closes(host([reading(SETTLED - S, ["t"]), ...misses]), [
				pane({ saved: false }),
			]),
		).toEqual(["p"]);
	});
});

describe("heldPollMs: who reads the host for a held pane", () => {
	test("a waiting pane reads every 10 s; an attached one never", () => {
		expect(
			heldPollMs({ attached: false, hold: "waiting", covered: true }),
		).toBe(HELD_WAITING_POLL_MS);
		expect(heldPollMs({ attached: true, hold: "ended", covered: false })).toBe(
			null,
		);
	});

	test("an ended pane leaves it to the background readings, unless its host has none (a cloud host): then every 30 s", () => {
		expect(heldPollMs({ attached: false, hold: "ended", covered: true })).toBe(
			null,
		);
		expect(heldPollMs({ attached: false, hold: "ended", covered: false })).toBe(
			HELD_UNCOVERED_POLL_MS,
		);
	});
});

test("a terminal is gone only by a trusted reading of this connection, taken since", () => {
	const without = reading(2 * S, ["other"]);
	const isGone = (more: Partial<HostLive>, since = S) =>
		isTerminalGone(
			{ readings: [without], connectedAt: 0, ...more },
			"t",
			since,
		);
	expect(isGone({})).toBe(true);
	expect(isGone({}, 3 * S)).toBe(false);
	expect(isGone({ connectedAt: null })).toBe(false);
	expect(isGone({ connectedAt: 3 * S })).toBe(false);
	expect(isGone({ readings: [] })).toBe(false);
	expect(isGone({ readings: [without, reading(3 * S, ["t"])] })).toBe(false);
	expect(isGone({ readings: [{ ...without, suspect: true }] })).toBe(false);
});
