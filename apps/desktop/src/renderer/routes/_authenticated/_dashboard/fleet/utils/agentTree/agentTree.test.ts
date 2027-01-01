import { describe, expect, test } from "bun:test";
import {
	type AgentTreeHost,
	type AgentTreeRow,
	buildAgentTree,
	type LineageSnapshot,
	runningSince,
	shortAgentTree,
} from "./agentTree";

type Live = LineageSnapshot["agents"][number];
type Row = LineageSnapshot["rows"][number];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const NOW = 100 * HOUR;

/** An agent called "x" has launch "x-launch" and session "x-session" in workspace "x-space". */
const agent = (
	name: string,
	{
		agentId = "claude",
		...more
	}: Partial<Omit<Live, "agentId">> & { agentId?: string } = {},
): Live => ({
	terminalId: name,
	workspaceId: `${name}-space`,
	agentId: agentId as Live["agentId"],
	definitionId: undefined,
	title: undefined,
	launchId: `${name}-launch`,
	agentSessionId: `${name}-session`,
	chatSessionId: undefined,
	startedAt: NOW - HOUR,
	lastEventAt: NOW,
	lastEventType: "Start",
	backgroundTasks: undefined,
	subagents: undefined,
	...more,
});

/** `parent` is "terminal" or "terminal@host", on the lead's Mac by default. */
const row = (name: string, parent: string, more: Partial<Row> = {}): Row => {
	const [terminal = parent, host = "a"] = parent.split("@");
	return {
		id: name,
		kind: "agent",
		workspaceId: `${name}-space`,
		label: name,
		title: null,
		terminalId: name,
		chatSessionId: null,
		agentId: "claude",
		launchId: `${name}-launch`,
		agentSessionId: `${name}-session`,
		engine: null,
		link: null,
		runStatus: null,
		parentHostId: host,
		parentWorkspaceId: `${terminal}-space`,
		parentTerminalId: terminal,
		parentAgentId: "claude",
		parentLaunchId: `${terminal}-launch`,
		parentAgentSessionId: `${terminal}-session`,
		parentChatSessionId: null,
		createdAt: NOW - HOUR,
		lastSeenAt: NOW,
		endedAt: null,
		...more,
	};
};

const run = (name: string, parent: string, more: Partial<Row> = {}): Row =>
	row(name, parent, {
		kind: "run",
		workspaceId: `${parent}-space`,
		terminalId: null,
		agentId: null,
		launchId: null,
		agentSessionId: null,
		engine: "codex",
		runStatus: "working",
		...more,
	});

const host = (
	hostId: string,
	snapshot: Partial<LineageSnapshot>,
	reachable = true,
): AgentTreeHost => ({
	hostId,
	name: `Mac ${hostId}`,
	reachable,
	snapshot: { rows: [], agents: [], resumed: [], ...snapshot },
});

const tree = (
	workspaceId: string,
	hosts: AgentTreeHost[],
	more: Partial<Parameters<typeof buildAgentTree>[0]> = {},
) =>
	buildAgentTree({
		workspaceId,
		hosts,
		workspaces: new Map(),
		hideEndedBefore: NOW - 24 * HOUR,
		quietBefore: NOW - HOUR / 4,
		maxRows: 200,
		...more,
	});

const shape = (rows: AgentTreeRow[]) =>
	rows.map(({ depth, name }) => `${"  ".repeat(depth)}${name}`);
const named = (rows: AgentTreeRow[], name: string) => {
	const found = rows.filter((candidate) => candidate.name === name);
	expect(found).toHaveLength(1);
	return found[0] as AgentTreeRow;
};
const lead = agent("lead", { agentId: "lead", startedAt: NOW - 2 * HOUR });

describe("buildAgentTree", () => {
	test("names an agent by its title now, then its last title, then its preset", () => {
		const { rows } = tree("lead-space", [
			host("a", {
				agents: [lead, agent("one", { title: "Fix the tests" })],
				rows: [
					row("one", "lead", { title: "Build slice 1" }),
					row("two", "lead", { title: "Build slice 2", endedAt: NOW }),
					row("three", "lead", { label: "Claude", endedAt: NOW }),
				],
			}),
		]);
		expect(rows.map(({ name }) => name).sort()).toEqual([
			"Build slice 2",
			"Claude",
			"Fix the tests",
			"lead",
		]);
	});

	test("shows a wave over three Macs, whole from the lead's workspace and from a child's", () => {
		const hosts = [
			host("a", { agents: [lead], rows: [run("codex slice", "lead")] }),
			host("b", {
				agents: [agent("builder")],
				rows: [row("builder", "lead", { createdAt: NOW - HOUR - 2 })],
			}),
			host("c", {
				agents: [agent("reviewer"), agent("stranger")],
				rows: [row("reviewer", "builder@b")],
			}),
		];
		const fromLead = tree("lead-space", hosts);
		expect(shape(fromLead.rows)).toEqual([
			"lead",
			"  builder",
			"    reviewer",
			"  codex slice",
		]);
		const fromChild = tree("reviewer-space", hosts);
		expect(shape(fromChild.rows)).toEqual(shape(fromLead.rows));
		expect(
			fromChild.rows.filter(({ current }) => current).map(({ name }) => name),
		).toEqual(["reviewer"]);
	});

	test("two leads in one workspace give two trees", () => {
		const { rows } = tree("lead-space", [
			host("a", {
				agents: [
					lead,
					agent("second", { agentId: "second", workspaceId: "lead-space" }),
					agent("one"),
					agent("two"),
				],
				rows: [row("one", "lead"), row("two", "second")],
			}),
		]);
		expect(shape(rows)).toEqual(["lead", "  one", "second", "  two"]);
	});

	test("a status change moves no row", () => {
		const rowsWhen = (first: string, second: string) =>
			shape(
				tree("lead-space", [
					host("a", {
						agents: [
							lead,
							agent("one", { lastEventType: first }),
							agent("two", { lastEventType: second }),
						],
						rows: [
							row("two", "lead", { createdAt: NOW - 1 }),
							row("one", "lead", { createdAt: NOW - 2 }),
						],
					}),
				]).rows,
			);
		expect(rowsWhen("Start", "PermissionRequest")).toEqual(
			rowsWhen("Stop", "Start"),
		);
	});

	test.each([
		["Attached", "starting"],
		["Start", "working"],
		["PermissionRequest", "waiting"],
		["Failed", "failed"],
		["Stop", "ready"],
	] as const)("an agent whose last event is %s is %s", (lastEventType, status) => {
		const { rows } = tree("lead-space", [
			host("a", { agents: [{ ...lead, lastEventType }] }),
		]);
		expect(rows[0]?.status).toBe(status);
	});

	test("a child is starting until its agent reports, and counts from when it was asked for", () => {
		const child = row("child", "lead", {
			lastSeenAt: null,
			launchId: null,
			agentSessionId: null,
			createdAt: NOW - 1,
		});
		const before = tree("lead-space", [
			host("a", { agents: [lead], rows: [child] }),
		]);
		expect(named(before.rows, "child").status).toBe("starting");
		const after = tree("lead-space", [
			host("a", {
				agents: [lead, agent("child", { startedAt: NOW })],
				rows: [child],
			}),
		]);
		expect(named(after.rows, "child")).toMatchObject({
			status: "working",
			startedAtMs: child.createdAt,
		});
		const silent = tree(
			"lead-space",
			[host("a", { agents: [lead], rows: [child] })],
			{ quietBefore: NOW },
		);
		expect(named(silent.rows, "child").status).toBe("unknown");
	});

	test("subagents are leaves that open but cannot be answered, and one question counts once", () => {
		const { rows, waiting, working } = tree("lead-space", [
			host("a", {
				agents: [
					{
						...lead,
						lastEventType: "PermissionRequest",
						subagents: [
							{ id: "asks", agentType: "asks", startedAt: 1, lastEventAt: 1 },
							{ id: "works", agentType: "works", startedAt: 2, lastEventAt: 2 },
						].map((subagent) =>
							subagent.id === "asks"
								? { ...subagent, awaitingPermissionSince: 1 }
								: subagent,
						),
					},
				],
			}),
		]);
		expect(shape(rows)).toEqual(["lead", "  asks", "  works"]);
		expect(rows[0]?.canAnswer).toBe(true);
		expect(rows[1]).toMatchObject({
			key: "a:lead:asks",
			kind: "subagent",
			status: "waiting",
			terminalId: "lead",
			subagentId: "asks",
			canAnswer: false,
		});
		expect({ waiting, working }).toEqual({ waiting: 1, working: 1 });
	});

	test("an ended child stays a day, or for as long as an agent it started lives", () => {
		const ended = (name: string, hoursAgo: number, parent = "lead") =>
			row(name, parent, { endedAt: NOW - hoursAgo * HOUR });
		const { rows } = tree("lead-space", [
			host("a", {
				agents: [lead, agent("grandchild")],
				rows: [
					ended("today", 3),
					ended("last week", 100),
					ended("old parent", 100),
					row("grandchild", "old parent"),
				],
			}),
		]);
		expect(shape(rows)).toEqual([
			"lead",
			"  old parent",
			"    grandchild",
			"  today",
		]);
		expect(named(rows, "today")).toMatchObject({
			status: "ended",
			endedAtMs: NOW - 3 * HOUR,
			canAnswer: false,
		});
	});

	test("a child that runs in a new terminal keeps its row and the agents it started", () => {
		const { rows } = tree("lead-space", [
			host("a", {
				agents: [
					lead,
					agent("child-2", { agentSessionId: undefined }),
					agent("grandchild"),
				],
				rows: [
					row("child", "lead", { terminalId: "child-2" }),
					row("grandchild", "child"),
				],
			}),
		]);
		expect(shape(rows)).toEqual(["lead", "  child", "    grandchild"]);
		expect(named(rows, "child")).toMatchObject({
			terminalId: "child-2",
			status: "working",
			endedAtMs: undefined,
		});
	});

	test.each([
		[
			"terminal agent",
			undefined,
			[
				{ from: "lead", to: "lead-1" },
				{ from: "lead-1", to: "lead-2" },
			],
		],
		["chat", "chat-1", []],
	])("a lead %s that restarts in a new terminal keeps its children", (_, chatSessionId, resumed) => {
		const { rows } = tree("lead-space", [
			host("a", {
				agents: [
					{
						...lead,
						chatSessionId,
						terminalId: "lead-2",
						launchId: undefined,
						agentSessionId: undefined,
					},
					agent("child"),
				],
				rows: [
					row("child", "lead", {
						parentLaunchId: null,
						parentAgentSessionId: null,
						parentChatSessionId: chatSessionId ?? null,
					}),
				],
				resumed,
			}),
		]);
		expect(shape(rows)).toEqual(["lead", "  child"]);
	});

	test("a later agent in an ended child's terminal is not the child", () => {
		const { rows } = tree("child-space", [
			host("a", {
				agents: [
					lead,
					agent("child", {
						agentId: "by hand",
						launchId: "later",
						agentSessionId: "later",
					}),
				],
				rows: [row("child", "lead", { endedAt: NOW - 1 })],
			}),
		]);
		expect(shape(rows)).toEqual(["lead", "  child", "by hand"]);
		expect(named(rows, "child").status).toBe("ended");
		expect(new Set(rows.map(({ key }) => key)).size).toBe(3);
	});

	test("a child in an archived workspace is marked and cannot be answered", () => {
		const { rows } = tree(
			"lead-space",
			[
				host("a", {
					agents: [lead, agent("child")],
					rows: [row("child", "lead")],
				}),
			],
			{
				workspaces: new Map([
					["child-space", { name: "Slice 1", archived: true }],
				]),
			},
		);
		expect(named(rows, "Slice 1")).toMatchObject({
			archived: true,
			workspaceName: "Slice 1",
			canAnswer: false,
		});
	});

	test("a child moved to another Mac is drawn once, there, even while both copies live", () => {
		const moved = agent("child-moved", {
			agentSessionId: "child-session",
			startedAt: NOW,
		});
		for (const old of [
			{ agents: [lead], rows: [row("child", "lead", { endedAt: NOW - 1 })] },
			{ agents: [lead, agent("child")], rows: [row("child", "lead")] },
		]) {
			const { rows } = tree("lead-space", [
				host("a", old),
				host("b", { agents: [moved] }),
			]);
			expect(shape(rows)).toEqual(["lead", "  child"]);
			expect(rows[1]).toMatchObject({
				hostId: "b",
				terminalId: "child-moved",
				status: "working",
			});
		}
	});

	test("a Mac that is gone cannot hide a copy that answers", () => {
		const { rows } = tree("lead-space", [
			host("a", { agents: [lead], rows: [row("child", "lead")] }),
			host("b", { agents: [agent("child", { startedAt: NOW + HOUR })] }, false),
			host("c", {
				agents: [
					agent("child-here", {
						agentSessionId: "child-session",
						startedAt: NOW,
					}),
				],
			}),
		]);
		expect(shape(rows)).toEqual(["lead", "  child"]);
		expect(rows[1]).toMatchObject({ hostId: "c", canAnswer: true });
	});

	test("a lead moved to another Mac keeps the children it started before", () => {
		const { rows } = tree("lead-moved-space", [
			host("a", {
				agents: [agent("before"), agent("after")],
				rows: [
					row("before", "lead", { createdAt: NOW - 2 }),
					row("after", "lead-moved@b", { createdAt: NOW - 1 }),
				],
			}),
			host("b", {
				agents: [
					agent("lead-moved", {
						agentId: "lead",
						agentSessionId: "lead-session",
					}),
				],
			}),
		]);
		expect(shape(rows)).toEqual(["lead", "  before", "  after"]);
	});

	test("an unreachable Mac keeps its rows, with a status no one can vouch for", () => {
		const { rows, working } = tree("lead-space", [
			host("a", { agents: [lead] }),
			host(
				"b",
				{
					agents: [agent("child")],
					rows: [
						row("child", "lead"),
						row("done", "lead", { endedAt: NOW - 1 }),
					],
				},
				false,
			),
		]);
		expect(named(rows, "child")).toMatchObject({
			status: "unknown",
			reachable: false,
			canAnswer: false,
		});
		expect(named(rows, "done").status).toBe("ended");
		expect(working).toBe(1);
	});

	test("children of a lead that is gone are roots that say where it was, in its workspace too", () => {
		const hosts = [
			host("b", { agents: [agent("child")], rows: [row("child", "lead")] }),
		];
		for (const workspaceId of ["child-space", "lead-space"]) {
			const { rows } = tree(workspaceId, hosts);
			expect(shape(rows)).toEqual(["child"]);
			expect(rows[0]?.missingParent).toEqual({
				hostId: "a",
				workspaceId: "lead-space",
			});
		}
	});

	test("agents that name each other as parents stop at the oldest", () => {
		const { rows } = tree("one-space", [
			host("a", {
				agents: [agent("one"), agent("two"), agent("three")],
				rows: [
					row("one", "three", { createdAt: NOW - 2 }),
					row("two", "one", { createdAt: NOW - 3 }),
					row("three", "two", { createdAt: NOW - 1 }),
				],
			}),
		]);
		expect(shape(rows)).toEqual(["two", "  three", "    one"]);
	});

	test("a wave of 500 keeps to the limit, with every waiting agent under its parent", () => {
		const children = Array.from({ length: 499 }, (_, index) => {
			const name = `child ${index}`;
			const parent = index % 50 === 49 ? `child ${index - 1}` : "lead";
			return {
				live: agent(name, {
					lastEventType: index % 50 === 49 ? "PermissionRequest" : "Stop",
				}),
				row: row(name, parent),
			};
		});
		const { rows, waiting, hidden } = tree("lead-space", [
			host("a", {
				agents: [lead, ...children.map((child) => child.live)],
				rows: children.map((child) => child.row),
			}),
		]);
		expect(rows).toHaveLength(200);
		expect(hidden).toBe(300);
		expect(waiting).toBe(9);
		expect(rows.filter(({ status }) => status === "waiting")).toHaveLength(9);
		const keys = new Set(rows.map(({ key }) => key));
		expect(
			rows.every(({ parentKey }) => !parentKey || keys.has(parentKey)),
		).toBe(true);
	});

	test("an agent alone in its workspace goes by the workspace's name", () => {
		const { rows } = tree(
			"lead-space",
			[
				host("a", {
					agents: [
						lead,
						agent("child", { title: "Read the brief" }),
						agent("second", { title: "Review it", workspaceId: "child-space" }),
						agent("only", { title: "Fix the tests" }),
					],
					rows: [
						row("child", "lead"),
						row("second", "lead", { workspaceId: "child-space" }),
						row("only", "lead"),
						run("builder", "only"),
					],
				}),
			],
			{
				workspaces: new Map([
					["child-space", { name: "Importer", archived: false }],
					["only-space", { name: "Exporter", archived: false }],
				]),
			},
		);
		expect(rows.map(({ name }) => name).sort()).toEqual(
			["builder", "Exporter", "lead", "Read the brief", "Review it"].sort(),
		);
	});

	test("the short tree keeps this workspace's agents, then who waits or works", () => {
		const children = ["done", "working", "waiting"].map((name) => ({
			live: agent(name, {
				lastEventType:
					{ done: "Stop", waiting: "PermissionRequest" }[name] ?? "Start",
			}),
			row: row(name, "lead"),
		}));
		const here = agent("here", {
			workspaceId: "lead-space",
			lastEventType: "Stop",
		});
		const full = tree("lead-space", [
			host("a", {
				agents: [lead, here, ...children.map(({ live }) => live)],
				rows: [
					...children.map((child) => child.row),
					row("here", "lead", { workspaceId: "lead-space" }),
					run("build 1", "lead", { runStatus: "done", endedAt: NOW }),
				],
			}),
		]);
		const short = shortAgentTree(full, 2);
		expect(shape(short.rows).sort()).toEqual(
			["lead", "  here", "  waiting", "  working"].sort(),
		);
		expect(short.hidden).toBe(2);
		expect(short.waiting).toBe(full.waiting);
	});

	test("an agent open here shows below any number of parents from elsewhere", () => {
		const parents = ["one", "two", "three"];
		const here = agent("here");
		const full = tree("here-space", [
			host("a", {
				agents: [...parents.map((name) => agent(name)), here],
				rows: [row("two", "one"), row("three", "two"), row("here", "three")],
			}),
		]);
		expect(shortAgentTree(full, 1).rows.at(-1)?.name).toBe("here");
	});

	test("the started tree leaves out the agent here, its parent and its siblings", () => {
		const subagent = { id: "sub", agentType: "Explore", startedAt: NOW };
		const hosts = [
			host("a", {
				agents: [
					lead,
					agent("here", { subagents: [{ ...subagent, lastEventAt: NOW }] }),
					agent("sibling"),
					agent("child"),
				],
				rows: [
					row("here", "lead"),
					row("sibling", "lead"),
					row("child", "here"),
					run("grandchild", "child"),
				],
			}),
		];
		const started = (workspace: string) =>
			shape(tree(workspace, hosts).startedRows).sort();
		expect(started("here-space")).toEqual(
			["Explore", "  grandchild", "child"].sort(),
		);
		expect(started("sibling-space")).toEqual([]);
	});

	test("the row limit never drops what this workspace started, nor a question for it", () => {
		const siblings = ["one", "two", "three", "four"];
		const ready = agent("ready", { lastEventType: "Stop" });
		const full = tree(
			"here-space",
			[
				host("a", {
					agents: [
						lead,
						agent("here"),
						agent("child"),
						ready,
						...siblings.map((name) =>
							agent(name, { lastEventType: "PermissionRequest" }),
						),
					],
					rows: [
						row("here", "lead"),
						row("child", "here"),
						row("ready", "here"),
						...siblings.map((name) => row(name, "lead")),
					],
				}),
			],
			{ maxRows: 4 },
		);
		expect(full.rows).toHaveLength(4);
		expect(full.rows.filter(({ status }) => status === "waiting")).toHaveLength(
			3,
		);
		expect(full.started).toBe(1);
		expect(shape(full.startedRows).sort()).toEqual(["child", "ready"]);
	});

	test("the time is that of the longest-running agent, not of one that waits for a message", () => {
		const { startedRows } = tree("lead-space", [
			host("a", {
				agents: [
					lead,
					agent("ready", { lastEventType: "Stop" }),
					agent("child"),
				],
				rows: [
					row("ready", "lead", { createdAt: NOW - 50 * MINUTE }),
					row("child", "lead", { createdAt: NOW - 20 * MINUTE }),
				],
			}),
		]);
		expect(runningSince({ startedRows }, [])).toBe(NOW - 20 * MINUTE);
		expect(
			runningSince({ startedRows }, [{ startedAtMs: NOW - 30 * MINUTE }]),
		).toBe(NOW - 30 * MINUTE);
		expect(runningSince({ startedRows: [] }, [])).toBeNull();
	});

	test("counts the agents a workspace started, not itself, its parent or the ended ones", () => {
		const subagent = { id: "sub", startedAt: NOW, lastEventAt: NOW };
		const hosts = [
			host("a", {
				agents: [{ ...lead, subagents: [subagent] }],
				rows: [
					run("asking", "lead", { runStatus: "waiting" }),
					run("done", "lead", { runStatus: "done", endedAt: NOW }),
				],
			}),
			host("b", {
				agents: [agent("builder")],
				rows: [row("builder", "lead")],
			}),
		];
		expect(tree("lead-space", hosts).started).toBe(2);
		const cut = tree("lead-space", hosts, { maxRows: 1 });
		expect(cut.started).toBe(2);
		expect(tree("builder-space", hosts).started).toBe(0);
		expect(tree("lead-space", hosts.slice(1)).started).toBe(1);
	});

	test("a run shows what its tool last said, and is unknown once the tool goes quiet", () => {
		const quiet = NOW - HOUR;
		const { rows, working } = tree("lead-space", [
			host("a", {
				agents: [{ ...lead, lastEventType: "Stop" }],
				rows: [
					run("working", "lead", { link: "https://example.com/run" }),
					run("waiting", "lead", { runStatus: "waiting" }),
					run("quiet", "lead", { lastSeenAt: quiet }),
					run("quiet waiting", "lead", {
						runStatus: "waiting",
						lastSeenAt: quiet,
					}),
					run("done", "lead", { runStatus: "done", endedAt: quiet }),
					run("failed", "lead", { runStatus: "failed", endedAt: quiet }),
					run("silent for days", "lead", { lastSeenAt: NOW - 50 * HOUR }),
				],
			}),
		]);
		expect(
			Object.fromEntries(rows.slice(1).map((r) => [r.name, r.status])),
		).toEqual({
			working: "working",
			waiting: "waiting",
			quiet: "unknown",
			"quiet waiting": "unknown",
			done: "ended",
			failed: "failed",
		});
		expect(working).toBe(1);
		expect(named(rows, "working")).toMatchObject({
			kind: "run",
			engine: "codex",
			link: "https://example.com/run",
			terminalId: undefined,
			canAnswer: false,
		});
	});
});
