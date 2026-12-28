import { describe, expect, test } from "bun:test";
import { checkMoved, mergeLine, moveLine } from "./move-session";

describe("moving a session", () => {
	test("starts the move, then waits for how it ended", () => {
		expect(moveLine({ workspaceId: "ws-1", hostId: "h", to: "Mac64" })).toBe(
			"Desktop/Agents/away/move Mac64 --workspace ws-1 --json --now && { Desktop/Agents/away/move wait --workspace ws-1 --json || true; }",
		);
	});

	test("a hand-over waits for the turn to end", () => {
		for (const to of ["claude", "codex"])
			expect(moveLine({ workspaceId: "ws", hostId: "h", to })).not.toContain(
				"--now",
			);
	});

	test("never puts anything but a name in the shell line", () => {
		for (const to of ["Mac64; rm x", "$(x)", ""])
			expect(() => moveLine({ workspaceId: "ws", hostId: "h", to })).toThrow();
	});

	test("a merge names the other session's workspace, and nothing else", () => {
		expect(mergeLine({ workspaceId: "a-1", hostId: "h", into: "b-2" })).toBe(
			"Desktop/Agents/away/move into b-2 --workspace a-1 --json && { Desktop/Agents/away/move wait --workspace a-1 --json || true; }",
		);
		for (const into of ["b; rm x", "$(x)", ""])
			expect(() =>
				mergeLine({ workspaceId: "a", hostId: "h", into }),
			).toThrow();
	});

	test("gives the command's reason when nothing moved", () => {
		checkMoved('{"started": true}\n{"state": "moved", "why": null}\n');
		expect(() =>
			checkMoved(
				'{"started": true}\n{"state": "failed", "why": "a land running"}',
			),
		).toThrow("a land running");
		expect(() => checkMoved("")).toThrow("didn't say");
	});
});
