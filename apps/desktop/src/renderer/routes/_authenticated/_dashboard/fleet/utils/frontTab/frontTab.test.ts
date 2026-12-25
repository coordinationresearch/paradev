import { describe, expect, test } from "bun:test";
import type { Tab, WorkspaceState } from "@superset/panes";
import { DEFAULT_TIDY_RULES } from "../tidyRules";
import {
	type AgentBinding,
	agentsHavePanes,
	frontTab,
	type LiveTerminal,
} from "./frontTab";

type P = { id: string; kind?: string; terminalId?: string; title?: string };

function tab(id: string, panes: P[], titleOverride?: string): Tab<unknown> {
	return {
		id,
		createdAt: 0,
		activePaneId: panes[0]?.id ?? null,
		...(titleOverride ? { titleOverride } : {}),
		layout: { type: "pane", paneId: panes[0]?.id ?? "" },
		panes: Object.fromEntries(
			panes.map((p) => [
				p.id,
				{
					id: p.id,
					kind: p.kind ?? "terminal",
					...(p.title ? { titleOverride: p.title } : {}),
					data: p.terminalId ? { terminalId: p.terminalId } : {},
				},
			]),
		),
	};
}

const layout = (
	front: string,
	tabs: Tab<unknown>[],
): WorkspaceState<unknown> => ({
	version: 1,
	tabs,
	activeTabId: front,
});

const agent = (
	terminalId: string,
	lastEventType = "Stop",
	lastEventAt = 1,
): AgentBinding => ({ terminalId, lastEventType, lastEventAt });

const PROMPT = "chappy@Mac64:~/Desktop/Repos/Fleet";

function pick(
	state: WorkspaceState<unknown>,
	terminals: LiveTerminal[],
	bindings: AgentBinding[] = [],
) {
	return frontTab({
		layout: state,
		terminals,
		bindings,
		rules: DEFAULT_TIDY_RULES,
	});
}

describe("frontTab: stay", () => {
	test("on a tab that isn't a terminal: a file, a page, a chat", () => {
		for (const kind of ["file", "pages-list", "chat-v3", "browser"]) {
			const state = layout("f", [
				tab("f", [{ id: "fp", kind }]),
				tab("a", [{ id: "ap", terminalId: "ta" }]),
			]);
			expect(pick(state, [{ terminalId: "ta" }], [agent("ta")])).toBeNull();
		}
	});

	test("on an agent", () => {
		const state = layout("a", [
			tab("a", [{ id: "ap", terminalId: "ta" }]),
			tab("b", [{ id: "bp", terminalId: "tb" }]),
		]);
		expect(
			pick(
				state,
				[{ terminalId: "ta" }, { terminalId: "tb" }],
				[agent("ta"), agent("tb", "Start")],
			),
		).toBeNull();
	});

	test("on a terminal running something", () => {
		const state = layout("r", [
			tab("r", [{ id: "rp", terminalId: "tr" }]),
			tab("a", [{ id: "ap", terminalId: "ta" }]),
		]);
		expect(
			pick(
				state,
				[{ terminalId: "tr", title: "bun test" }, { terminalId: "ta" }],
				[agent("ta")],
			),
		).toBeNull();
	});

	test("when nothing else holds an agent or a running command", () => {
		const state = layout("s", [
			tab("s", [{ id: "sp", terminalId: "ts" }]),
			tab("o", [{ id: "op", terminalId: "to" }]),
		]);
		expect(
			pick(state, [
				{ terminalId: "ts", title: PROMPT },
				{ terminalId: "to", title: PROMPT },
			]),
		).toBeNull();
	});
});

describe("frontTab: go", () => {
	test("from an idle shell to the agent", () => {
		const state = layout("s", [
			tab("s", [{ id: "sp", terminalId: "ts" }]),
			tab("a", [{ id: "ap", terminalId: "ta" }]),
		]);
		expect(
			pick(
				state,
				[{ terminalId: "ts", title: PROMPT }, { terminalId: "ta" }],
				[agent("ta")],
			),
		).toEqual({ tabId: "a", paneId: "ap" });
	});

	test("from a dead pane to the agent", () => {
		const state = layout("d", [
			tab("d", [{ id: "dp", terminalId: "gone" }]),
			tab("a", [{ id: "ap", terminalId: "ta" }]),
		]);
		expect(pick(state, [{ terminalId: "ta" }], [agent("ta")])).toEqual({
			tabId: "a",
			paneId: "ap",
		});
	});

	test("from the setup tab, even while its command runs", () => {
		const state = layout("setup", [
			tab("setup", [{ id: "sp", terminalId: "ts" }], "Workspace Setup"),
			tab("a", [{ id: "ap", terminalId: "ta" }]),
		]);
		expect(
			pick(
				state,
				[{ terminalId: "ts", title: "bun install" }, { terminalId: "ta" }],
				[agent("ta")],
			),
		).toEqual({ tabId: "a", paneId: "ap" });
	});

	test("a working agent before an idle one, then the one heard from last", () => {
		const tabs = [
			tab("s", [{ id: "sp", terminalId: "ts" }]),
			tab("old", [{ id: "op", terminalId: "to" }]),
			tab("new", [{ id: "np", terminalId: "tn" }]),
			tab("work", [{ id: "wp", terminalId: "tw" }]),
		];
		const terminals = ["ts", "to", "tn", "tw"].map((terminalId) => ({
			terminalId,
		}));
		expect(
			pick(layout("s", tabs), terminals, [
				agent("to", "Stop", 5),
				agent("tn", "Stop", 9),
				agent("tw", "Start", 1),
			]),
		).toEqual({ tabId: "work", paneId: "wp" });
		expect(
			pick(layout("s", tabs), terminals, [
				agent("to", "Stop", 5),
				agent("tn", "Stop", 9),
			]),
		).toEqual({ tabId: "new", paneId: "np" });
	});

	test("with no agent, to a terminal running something", () => {
		const state = layout("s", [
			tab("s", [{ id: "sp", terminalId: "ts" }]),
			tab("r", [{ id: "rp", terminalId: "tr" }]),
		]);
		expect(
			pick(state, [
				{ terminalId: "ts", title: PROMPT },
				{ terminalId: "tr", title: "✳ Fix the queue" },
			]),
		).toEqual({ tabId: "r", paneId: "rp" });
	});
});

describe("frontTab: what counts as an agent", () => {
	test("an ended binding or one whose terminal isn't live is not an agent", () => {
		const state = layout("s", [
			tab("s", [{ id: "sp", terminalId: "ts" }]),
			tab("e", [{ id: "ep", terminalId: "te" }]),
			tab("g", [{ id: "gp", terminalId: "tg" }]),
		]);
		expect(
			pick(
				state,
				[{ terminalId: "ts", title: PROMPT }, { terminalId: "te" }],
				[{ ...agent("te"), endedAt: 5 }, agent("tg")],
			),
		).toBeNull();
	});

	test("a starting binding counts as an idle agent", () => {
		const state = layout("s", [
			tab("s", [{ id: "sp", terminalId: "ts" }]),
			tab("a", [{ id: "ap", terminalId: "ta" }]),
			tab("r", [{ id: "rp", terminalId: "tr" }]),
		]);
		expect(
			pick(
				state,
				[
					{ terminalId: "ts", title: PROMPT },
					{ terminalId: "ta" },
					{ terminalId: "tr", title: "vim" },
				],
				[agent("ta", "Attached")],
			),
		).toEqual({ tabId: "a", paneId: "ap" });
	});

	test("a Claude that lost its binding runs something by its title", () => {
		const state = layout("r", [
			tab("r", [{ id: "rp", terminalId: "tr" }]),
			tab("a", [{ id: "ap", terminalId: "ta" }]),
		]);
		expect(
			pick(
				state,
				[{ terminalId: "tr", title: "✳ Queue design" }, { terminalId: "ta" }],
				[agent("ta")],
			),
		).toBeNull();
	});
});

describe("agentsHavePanes: the decision waits for reconcile's tabs", () => {
	const main = layout("one", [tab("one", [{ id: "a", terminalId: "t-a" }])]);
	const right = layout("r", [tab("r", [{ id: "b", terminalId: "t-b" }])]);
	const live = [{ terminalId: "t-a" }, { terminalId: "t-b" }];
	const none = () => false;

	test("true when every live agent has a pane, in either area", () => {
		expect(
			agentsHavePanes({
				layouts: [main, right],
				terminals: live,
				bindings: [agent("t-a"), agent("t-b")],
				isHidden: none,
			}),
		).toBe(true);
	});

	test("false while a live agent has no pane yet", () => {
		expect(
			agentsHavePanes({
				layouts: [main],
				terminals: live,
				bindings: [agent("t-a"), agent("t-b")],
				isHidden: none,
			}),
		).toBe(false);
	});

	test("an ended, gone or hidden agent isn't waited for", () => {
		expect(
			agentsHavePanes({
				layouts: [main],
				terminals: [...live, { terminalId: "t-c" }],
				bindings: [
					agent("t-a"),
					{ ...agent("t-b"), endedAt: 5 },
					agent("t-gone"),
					agent("t-c"),
				],
				isHidden: (id) => id === "t-c",
			}),
		).toBe(true);
	});
});
