import { expect, jest, test } from "bun:test";
import { TRPCClientError } from "@trpc/client";
import type { FleetPick, FleetQuestion } from "../fleetAsks";
import { typeAnswer } from "./typeAnswer";

type Given = Parameters<typeof typeAnswer>[0];

const ask: FleetQuestion = {
	hostId: "h1",
	workspace: "w1",
	terminal: "t1",
	id: "q1",
	hash: "a1",
	ask: "Ship the blue icon?",
	recommendation: "Yes, ship it",
	key: "k1",
	readAt: 1_000,
	suggestions: {
		set: "s1",
		items: [
			{ n: 1, text: "Yes, and the red one", sends: true },
			{ n: 2, text: " /clear", sends: true },
			{ n: 3, text: "!ls", sends: true },
		],
	},
};
const TAKE: FleetPick = {
	n: 0,
	set: null,
	text: "Yes, ship it",
	edited: false,
};
const PICK: FleetPick = {
	n: 1,
	set: "s1",
	text: "Yes, and the red one",
	edited: false,
};
const agent = {
	agentId: "claude",
	agentSessionId: "s-1",
	lastEventType: "Stop",
	lastEventAt: 900_000,
} as NonNullable<Given["agent"]>;

async function run(
	given: Partial<Given> = {},
	says: () => Promise<unknown> = async () => ({ sent: true }),
) {
	const sent: unknown[] = [];
	const client = {
		terminal: {
			answerWhileRead: {
				mutate: (input: unknown) => {
					sent.push(input);
					return says();
				},
			},
		},
	} as unknown as Given["client"];
	const result = await typeAnswer({
		ask,
		pick: TAKE,
		agent,
		client,
		...given,
	});
	return { sent, result };
}

test("Take goes in one trip, in the words the sorter uses, for the turn that asked", async () => {
	const { sent, result } = await run();
	expect(result).toEqual({
		isSent: true,
		typed: {
			text: "Yes, ship it (Your recommendation, sent via ParaFleet Driver, pressed by the user.)",
			after: 900_000,
		},
	});
	expect(sent).toEqual([
		{
			workspaceId: "w1",
			terminalId: "t1",
			text: "Yes, ship it (Your recommendation, sent via ParaFleet Driver, pressed by the user.)",
			sessionId: "s-1",
			read: 900_000,
		},
	]);
});

test("a suggested answer says that the user picked it", async () => {
	const { sent } = await run({ pick: PICK });
	expect(sent).toMatchObject([
		{
			text: "Yes, and the red one (Suggested answer, sent via ParaFleet Driver, pressed by the user.)",
		},
	]);
});

test.each<[string, Partial<Given>]>([
	["the user's own words", { pick: { ...PICK, edited: true } }],
	["a command", { pick: { ...PICK, n: 2, text: " /clear" } }],
	["a shell line", { pick: { ...PICK, n: 3, text: "!ls" } }],
	["an answer to an earlier question", { pick: { ...PICK, set: "s0" } }],
	["an answer whose words changed", { pick: { ...PICK, text: "Yes" } }],
	["a recommendation that changed", { pick: { ...TAKE, text: "Yes" } }],
	...["/ship it", "#note", "Use [redacted]"].map(
		(text): [string, Partial<Given>] => [
			`a recommendation of ${text}`,
			{ pick: { ...TAKE, text }, ask: { ...ask, recommendation: text } },
		],
	),
	[
		"an answer to edit first",
		{
			pick: PICK,
			ask: {
				...ask,
				suggestions: {
					set: "s1",
					items: [{ n: 1, text: PICK.text, sends: false }],
				},
			},
		},
	],
	["a board without the scan's time", { ask: { ...ask, readAt: undefined } }],
	[
		"a turn that ended after the scan began",
		{ agent: { ...agent, lastEventAt: 1_000_500 } },
	],
	[
		"one that ended within the clocks' slack",
		{ agent: { ...agent, lastEventAt: 995_000 } },
	],
	["no agent", { agent: undefined }],
	["an agent that ended", { agent: { ...agent, endedAt: 950_000 } }],
	["Codex", { agent: { ...agent, agentId: "codex" } }],
	["an agent at work", { agent: { ...agent, lastEventType: "Start" } }],
	[
		"one that asks for permission",
		{ agent: { ...agent, lastEventType: "PermissionRequest" } },
	],
	[
		"a session without an id",
		{ agent: { ...agent, agentSessionId: undefined } },
	],
	["a Mac this window can't reach", { client: null }],
])("the launcher gets %s, and nothing is typed", async (_name, given) => {
	const { sent, result } = await run(given);
	expect(result).toBeNull();
	expect(sent).toEqual([]);
});

const refusal = (code: string) =>
	TRPCClientError.from({
		error: { message: "no", code: -32000, data: { code } },
	});

test.each([
	"closed",
	"asking",
	"moved-on",
	"refused",
	"not-empty",
])("a Mac that says %s typed nothing, so the launcher may send it", async (why) => {
	const { result } = await run({}, async () => ({ sent: false, why }));
	expect(result).toBeNull();
});

test("a Mac on a version without the call typed nothing", async () => {
	const { result } = await run({}, () => Promise.reject(refusal("NOT_FOUND")));
	expect(result).toBeNull();
});

test("text without its Return is uncertain, and says what to do", async () => {
	const { result } = await run({}, async () => ({
		sent: false,
		why: "in-doubt",
	}));
	expect(result).toEqual({
		isSent: false,
		why: "Your answer may be in the box, not sent. Look before you press Return",
		uncertain: true,
	});
});

test("a question that another window answered gets no second answer", async () => {
	const { result } = await run({}, async () => ({
		sent: false,
		why: "answered",
	}));
	expect(result).toEqual({
		isSent: false,
		why: "This question already got an answer. Look at the terminal first",
		uncertain: true,
	});
});

test("a Mac that never answers may have typed it", async () => {
	jest.useFakeTimers();
	try {
		const late = run({}, () => new Promise(() => {}));
		jest.advanceTimersByTime(15_000);
		expect((await late).result).toEqual({
			isSent: false,
			why: null,
			uncertain: true,
		});
	} finally {
		jest.useRealTimers();
	}
});

test.each([
	["a lost link", new TypeError("fetch failed")],
	["no word in time", new DOMException("late", "TimeoutError")],
	["an error on the Mac", refusal("INTERNAL_SERVER_ERROR")],
])("after %s it may have been typed", async (_name, error) => {
	const { result } = await run({}, () => Promise.reject(error));
	expect(result).toEqual({ isSent: false, why: null, uncertain: true });
});
