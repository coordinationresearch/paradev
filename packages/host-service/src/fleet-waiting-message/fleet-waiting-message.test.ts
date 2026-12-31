import { expect, test } from "bun:test";
import type { sendAgentMessage } from "../terminal/terminal";
import type { TerminalAgentBinding } from "../terminal-agents/types";
import { sendWhileRead, whyNotSent } from "./fleet-waiting-message";

type Send = typeof sendAgentMessage;

const binding = {
	terminalId: "t",
	workspaceId: "w",
	agentId: "claude",
	agentSessionId: "s",
	startedAt: 1,
	lastEventAt: 5,
	lastEventType: "Stop",
} as TerminalAgentBinding;
const message = {
	workspaceId: "w",
	terminalId: "t",
	text: "why?",
	sessionId: "s",
	read: 5,
};

test.each<[string, object, ReturnType<typeof whyNotSent>]>([
	["the reply the user read is still the last", {}, null],
	["it replied again", { lastEventAt: 6 }, "moved-on"],
	["its clock was set back", { lastEventAt: 4 }, "moved-on"],
	[
		"it asks for a permission",
		{ lastEventType: "PermissionRequest" },
		"asking",
	],
	["it's another session", { agentSessionId: "x" }, "closed"],
	["it ended", { endedAt: 9 }, "closed"],
])("%s: %p", (_, change, why) => {
	expect(whyNotSent({ ...binding, ...change }, message)).toBe(why);
});

test("a message written on the live session goes whatever the last event was", () => {
	expect(
		whyNotSent(
			{ ...binding, lastEventAt: 9 },
			{ sessionId: "s", read: "live" },
		),
	).toBeNull();
});

function host(send: (isValid: () => Promise<boolean>) => ReturnType<Send>) {
	const agent = { now: binding };
	const run = () =>
		sendWhileRead(
			message,
			{ db: {} as never, terminalAgentStore: { get: () => agent.now } },
			((input) =>
				send(
					async () => (await input.acquireDelivery?.())?.isValid() ?? true,
				)) as Send,
		);
	return { agent, run };
}

test("a turn that starts while the send is queued is refused", async () => {
	const { agent, run } = host(async (isValid) => {
		agent.now = { ...binding, lastEventType: "Start", lastEventAt: 8 };
		return (await isValid())
			? { success: true }
			: { kind: "SESSION_NOT_ACTIVE", error: "no longer current" };
	});
	expect(await run()).toEqual({ sent: false, why: "moved-on" });
});

test("an event between the text and Enter leaves it to the user", async () => {
	const { run } = host(async () => ({
		kind: "SESSION_NOT_ACTIVE",
		error: "no longer current",
		inputStaged: true,
	}));
	expect(await run()).toEqual({ sent: false, why: "in-doubt" });
});

test("it goes, and another failure keeps the Mac's words", async () => {
	expect(await host(async () => ({ success: true })).run()).toEqual({
		sent: true,
	});
	const { run } = host(async () => ({ kind: "SESSION_EXITED", error: "gone" }));
	expect(await run()).toEqual({ sent: false, why: "refused", detail: "gone" });
});
