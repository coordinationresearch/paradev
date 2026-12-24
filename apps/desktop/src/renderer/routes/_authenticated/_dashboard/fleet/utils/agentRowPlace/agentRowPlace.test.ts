import { expect, test } from "bun:test";
import { agentRowPlace } from "./agentRowPlace";

test("only what the workspace on screen can't show opens in the pane", () => {
	const place = (
		kind: "agent" | "subagent" | "run",
		current: boolean,
		chatSessionId?: string,
	) => agentRowPlace({ kind, current, chatSessionId });

	expect(place("agent", true)).toBe("workspace");
	expect(place("subagent", true, "chat")).toBe("workspace");
	expect(place("subagent", true)).toBe("pane");
	expect(place("agent", false)).toBe("pane");
	expect(place("run", true)).toBe("link");
});
