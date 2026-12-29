import { describe, expect, test } from "bun:test";
import { pickTerminal } from "./pickTerminal";

const session = (terminalId: string, createdAt: number, exited = false) => ({
	terminalId,
	createdAt,
	exited,
});

describe("pickTerminal", () => {
	const sessions = [
		session("new", 3),
		session("old", 1),
		session("dead", 0, true),
	];

	test("the live agent heard from last", () => {
		const bindings = [
			{ terminalId: "old", lastEventAt: 5 },
			{ terminalId: "new", lastEventAt: 9 },
			{ terminalId: "dead", lastEventAt: 20 },
		];
		expect(pickTerminal({ current: null, sessions, bindings })).toBe("new");
	});

	test("the oldest live session when no agent is live", () => {
		const bindings = [{ terminalId: "new", lastEventAt: 9, endedAt: 10 }];
		expect(pickTerminal({ current: null, sessions, bindings })).toBe("old");
	});

	test("keeps its pick until that session ends", () => {
		const bindings = [{ terminalId: "new", lastEventAt: 9 }];
		expect(pickTerminal({ current: "old", sessions, bindings })).toBe("old");
		expect(pickTerminal({ current: "dead", sessions, bindings })).toBe("new");
	});

	test("nothing live, nothing picked", () => {
		expect(
			pickTerminal({ current: "x", sessions: [], bindings: [] }),
		).toBeNull();
	});
});
