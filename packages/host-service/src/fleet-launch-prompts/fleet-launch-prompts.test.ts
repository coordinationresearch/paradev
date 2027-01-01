import { beforeEach, expect, test } from "bun:test";
import type { TerminalLifecycleEvent } from "../events/event-bus";
import { TerminalAgentStore } from "../terminal-agents";
import { createLaunchPrompts } from "./fleet-launch-prompts";

let store: TerminalAgentStore;
let prompts: ReturnType<typeof createLaunchPrompts>;
let lifecycle: (event: TerminalLifecycleEvent) => void;

const report = (eventType: string, agentSessionId = "one") =>
	store.recordEvent({
		terminalId: "terminal",
		workspaceId: "workspace",
		eventType,
		agentId: "claude",
		agentSessionId,
		occurredAt: 1,
	});
const kept = () => prompts.get("terminal", "workspace");

beforeEach(() => {
	store = new TerminalAgentStore();
	prompts = createLaunchPrompts(2);
	prompts.follow(store, {
		onTerminalLifecycle: (listener) => {
			lifecycle = listener;
			return () => {};
		},
	});
	prompts.keep("terminal", "workspace", "Fix the build");
});

test("a prompt is kept while its agent starts and works, for its own workspace", () => {
	expect(kept()).toBe("Fix the build");
	report("Attached");
	report("Start");
	expect(kept()).toBe("Fix the build");
	expect(prompts.get("terminal", "another")).toBeNull();
});

test("it names the agent it started and how long ago, unless a setup script runs first", () => {
	let now = 1_000;
	const launches = createLaunchPrompts(2, () => now);
	launches.keep("terminal", "workspace", "Fix the build", "claude");
	launches.keep("setup", "workspace", "Fix the build");
	now = 1_400;
	expect(launches.starting("terminal", "workspace")).toEqual({
		agentId: "claude",
		prompt: "Fix the build",
		ageMs: 400,
	});
	expect(launches.starting("terminal", "another")).toBeNull();
	expect(launches.starting("setup", "workspace")).toBeNull();
});

test("it goes when the turn ends", () => {
	report("Attached");
	report("Stop");
	expect(kept()).toBeNull();
});

test("it goes when its agent leaves and the terminal stays", () => {
	report("Attached");
	report("Detached");
	expect(kept()).toBeNull();
});

test("it goes when its terminal ends before the turn does", () => {
	report("Start");
	lifecycle({
		eventType: "exit",
		workspaceId: "workspace",
		terminalId: "terminal",
		exitCode: 1,
		signal: 0,
		occurredAt: 2,
	});
	expect(kept()).toBeNull();
});

test("it goes when the agent moves to another conversation", () => {
	report("Attached");
	report("Attached", "two");
	expect(kept()).toBeNull();
});

test("the oldest goes when there are too many, and an empty one isn't kept", () => {
	prompts.keep("second", "workspace", "Two");
	prompts.keep("empty", "workspace", null);
	expect(kept()).toBe("Fix the build");
	prompts.keep("third", "workspace", "Three");
	expect(kept()).toBeNull();
	expect(prompts.get("third", "workspace")).toBe("Three");
});
