import { beforeEach, expect, test } from "bun:test";
import type { sendAgentMessage, snapshotSession } from "../terminal/terminal";
import type { TerminalAgentBinding } from "../terminal-agents/types";
import { answerWhileRead } from "./fleet-answer";

const LINE = "─".repeat(60);
const box = (input: string) => [
	"⏺ Ship the blue icon?",
	"",
	LINE,
	input,
	LINE,
	"  Model",
];
const EMPTY = box("❯\u00a0");
const DRAFT = box("❯ no, the green one");

let turn = 0;
let agent: TerminalAgentBinding;
let typed: string[];
beforeEach(() => {
	typed = [];
	agent = {
		terminalId: "t",
		workspaceId: "w",
		agentId: "claude",
		agentSessionId: "s",
		startedAt: 1,
		lastEventAt: ++turn,
		lastEventType: "Stop",
	} as TerminalAgentBinding;
});

type Sent = Awaited<ReturnType<typeof sendAgentMessage>>;

let queue: Promise<unknown> = Promise.resolve();

function answer({
	read = turn,
	screen = async () => ({ success: true, text: EMPTY.join("\n") }) as object,
	says = { success: true } as Sent | Promise<Sent>,
} = {}) {
	return answerWhileRead(
		{
			workspaceId: "w",
			terminalId: "t",
			text: "yes",
			sessionId: "s",
			read,
		},
		{ db: {} as never, terminalAgentStore: { get: () => agent } },
		{
			snapshot: screen as unknown as typeof snapshotSession,
			send: (({ text, acquireDelivery }) => {
				// The terminal takes one send at a time.
				const task = queue.then(async (): Promise<Sent> => {
					if (!(await acquireDelivery?.())?.isValid()) {
						return { kind: "SESSION_NOT_ACTIVE", error: "no longer current" };
					}
					typed.push(text);
					return says;
				});
				queue = task;
				return task;
			}) as typeof sendAgentMessage,
		},
	);
}

test("an answer goes over an empty box, once for a turn", async () => {
	const both = await Promise.all([answer(), answer()]);
	expect(both).toEqual([{ sent: true }, { sent: false, why: "answered" }]);
	expect(await answer()).toEqual({ sent: false, why: "answered" });
	expect(typed).toEqual(["yes"]);
});

test("the next turn takes an answer", async () => {
	await answer();
	agent = { ...agent, lastEventAt: ++turn };
	expect(await answer()).toEqual({ sent: true });
});

test("a draft, or a screen that can't be read, gets nothing and the turn stays open", async () => {
	const draft = async () => ({ success: true, text: DRAFT.join("\n") });
	const gone = async () => ({ kind: "SESSION_NOT_FOUND", error: "gone" });
	const failed = () => Promise.reject(new Error("the daemon is down"));
	for (const screen of [draft, gone, failed]) {
		expect(await answer({ screen })).toEqual({ sent: false, why: "not-empty" });
	}
	expect(typed).toEqual([]);
	expect(await answer()).toEqual({ sent: true });
});

test("a turn that starts while the screen is read gets nothing", async () => {
	const screen = async () => {
		agent = { ...agent, lastEventType: "Start", lastEventAt: turn + 0.5 };
		return { success: true, text: EMPTY.join("\n") };
	};
	expect(await answer({ screen })).toEqual({ sent: false, why: "moved-on" });
	expect(typed).toEqual([]);
});

test("text left in the box without its Return takes no second answer", async () => {
	const says: Sent = {
		kind: "SESSION_NOT_ACTIVE",
		error: "no longer current",
		inputStaged: true,
	};
	expect(await answer({ says })).toEqual({ sent: false, why: "in-doubt" });
	expect(await answer()).toEqual({ sent: false, why: "answered" });
});

test("a second window's answer that comes after the agent began has been answered", async () => {
	const read = turn;
	await answer();
	agent = { ...agent, lastEventType: "Start", lastEventAt: ++turn };
	expect(await answer({ read })).toEqual({ sent: false, why: "answered" });
});

test("a draft typed while a send ahead of it holds the terminal gets nothing", async () => {
	let screen = EMPTY;
	let release = () => {};
	queue = new Promise<void>((resolve) => {
		release = resolve;
	});
	const late = answer({
		screen: async () => ({ success: true, text: screen.join("\n") }),
	});
	screen = DRAFT;
	release();
	expect(await late).toEqual({ sent: false, why: "not-empty" });
	expect(typed).toEqual([]);
});

test("an old answer that gives up leaves the next turn's alone", async () => {
	const read = turn;
	agent = { ...agent, lastEventAt: ++turn };
	const [old, next] = await Promise.all([answer({ read }), answer()]);
	expect(old).toEqual({ sent: false, why: "moved-on" });
	expect(next).toEqual({ sent: true });
	expect(await answer()).toEqual({ sent: false, why: "answered" });
});

test("a second answer hears back only once the first one's Return is in", async () => {
	let enter = () => {};
	const entered = new Promise<Sent>((resolve) => {
		enter = () => resolve({ success: true });
	});
	const first = answer({ says: entered });
	let isBack = false;
	const second = answer().finally(() => {
		isBack = true;
	});
	await Bun.sleep(5);
	expect(typed).toEqual(["yes"]);
	expect(isBack).toBe(false);
	enter();
	expect(await first).toEqual({ sent: true });
	expect(await second).toEqual({ sent: false, why: "answered" });
});
