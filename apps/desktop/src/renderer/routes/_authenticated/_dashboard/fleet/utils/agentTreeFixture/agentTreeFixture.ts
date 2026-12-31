import type { AgentTreeRow } from "../agentTree";

export const STORY_NOW = Date.UTC(2026, 11, 23, 17, 0);
export const minutesAgo = (minutes: number) => STORY_NOW - minutes * 60_000;

export function storyRow(
	name: string,
	depth: number,
	startedMinutesAgo: number,
	rest: Partial<AgentTreeRow> = {},
): AgentTreeRow {
	return {
		key: name,
		depth,
		kind: "agent",
		name,
		engine: "claude",
		hostId: "mac64",
		hostName: "Mac64",
		workspaceId: name,
		workspaceName: name,
		status: "working",
		startedAtMs: minutesAgo(startedMinutesAgo),
		current: false,
		reachable: true,
		archived: false,
		canAnswer: true,
		...rest,
	};
}

/** The rows under a lead, as its own workspace lists them. */
export const startedStoryRows = (rows: readonly AgentTreeRow[]) =>
	rows
		.filter(({ depth }) => depth > 0)
		.map((row) => ({ ...row, depth: row.depth - 1 }));

const lead = storyRow("Merge slice 2", 0, 42, {
	current: true,
	workspaceName: "Importer wave",
});
const asking = storyRow("Build the settings page", 1, 6, {
	engine: "codex",
	status: "waiting",
});

export const storyWave = {
	lead,
	asking,
	rows: [
		lead,
		storyRow("Build the importer", 1, 18, {
			engine: "codex",
			hostId: "studio32",
			hostName: "Studio32",
		}),
		storyRow("Review the importer diff", 2, 2, {
			kind: "subagent",
			engine: undefined,
			workspaceName: "Build the importer",
		}),
		asking,
		storyRow("Write the docs", 1, 31, {
			status: "ended",
			endedAtMs: minutesAgo(4),
		}),
	],
};
