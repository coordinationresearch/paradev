import { describe, expect, test } from "bun:test";
import { assertAgentTakesText } from "./fleet-agent-only";

describe("assertAgentTakesText", () => {
	test("a live agent takes it", () => {
		expect(() => assertAgentTakesText({ lastEventType: "Stop" })).not.toThrow();
	});

	test("only the agent that asked takes it", () => {
		const binding = { lastEventType: "Stop", agentSessionId: "a" };
		expect(() => assertAgentTakesText(binding, "a")).not.toThrow();
		expect(() => assertAgentTakesText(binding, "b")).toThrow(/closed/);
		expect(() => assertAgentTakesText({ lastEventType: "Stop" }, "a")).toThrow(
			/closed/,
		);
	});

	test.each([
		["a shell", undefined, /closed/],
		["an agent that ended", { lastEventType: "Stop", endedAt: 1 }, /closed/],
		["a permission choice", { lastEventType: "PermissionRequest" }, /choice/],
	])("%s doesn't", (_, binding, message) => {
		expect(() => assertAgentTakesText(binding)).toThrow(message);
	});
});
