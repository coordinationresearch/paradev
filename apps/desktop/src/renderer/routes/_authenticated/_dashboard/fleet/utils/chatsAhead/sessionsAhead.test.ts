import { expect, test } from "bun:test";
import type { TerminalAgentBinding } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { sessionsAhead } from "./sessionsAhead";

const workspace = (
	terminalId: string,
	lastEventAt: number,
	{ lastEventType = "Stop", agentId = "claude" } = {},
) => ({
	bindings: new Map([
		[
			terminalId,
			{
				terminalId,
				lastEventAt,
				lastEventType,
				agentId,
			} as TerminalAgentBinding,
		],
	]),
});

test("the sessions with a chat, the last to stop first and working ones last, on a Mac that answers", () => {
	const workspaces = new Map([
		["old", workspace("t-old", 1)],
		["new", workspace("t-new", 3)],
		["asking", workspace("t-ask", 2, { lastEventType: "PermissionRequest" })],
		["working", workspace("t-work", 9, { lastEventType: "Start" })],
		["other-agent", workspace("t-other", 9, { agentId: "gemini" })],
		["away", workspace("t-away", 9)],
	]);
	const hostUrlOf = (id: string) => (id === "away" ? null : "http://mac");
	const ids = (most?: number) =>
		sessionsAhead(workspaces, hostUrlOf, most).map((s) => s.terminalId);
	expect(ids()).toEqual(["t-new", "t-ask", "t-old", "t-work"]);
	expect(ids(1)).toEqual(["t-new"]);
});

test("a working session is read again when it stops, not at each event", () => {
	const versionAt = (at: number, lastEventType: string) =>
		sessionsAhead(
			new Map([["w", workspace("t", at, { lastEventType })]]),
			() => "http://mac",
		)[0]?.version;
	expect(versionAt(5, "Start")).toBe(versionAt(6, "Start"));
	expect(versionAt(7, "Stop")).not.toBe(versionAt(6, "Start"));
	expect(versionAt(9, "Stop")).not.toBe(versionAt(7, "Stop"));
});
