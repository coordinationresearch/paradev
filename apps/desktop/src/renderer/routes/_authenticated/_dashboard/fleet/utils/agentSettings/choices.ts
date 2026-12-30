import { getAgentModelSupport } from "@superset/shared/agent-models";
import { modelPicks } from "../modelCommands";

type AgentId = "claude" | "codex";

export interface ModelChoice {
	id: string;
	/** As the agent's own list has it, without Claude's release. */
	name: string;
	efforts: { id: string; label: string }[];
}

/** The models the launcher's "/" offers for this agent, with their thinking levels. */
function modelChoices(agentId: AgentId): ModelChoice[] {
	const models = getAgentModelSupport(agentId)?.models ?? [];
	const picks = modelPicks([{ id: agentId, presetId: agentId, models }], "");
	const choices = new Map<string, ModelChoice>();
	for (const { modelId, title, release, effort } of picks) {
		if (effort === undefined) {
			choices.set(modelId, {
				id: modelId,
				name: release ? `${release} ${title}` : title,
				efforts: [],
			});
		} else {
			choices.get(modelId)?.efforts.push({
				id: effort,
				label: EFFORT_LABELS[effort] ?? effort,
			});
		}
	}
	return [...choices.values()];
}

const EFFORT_LABELS: Record<string, string> = {
	low: "Low",
	medium: "Medium",
	high: "High",
	xhigh: "xHigh",
	max: "Max",
};

/** "claude-opus-5-6" as "Opus 5.6", and "gpt-6.2-sol" as "GPT-6.2 Sol". */
export function modelName(id: string): string {
	const [, family, major, minor] =
		/^claude-([a-z]+)-(\d+)(?:-(\d{1,2})(?!\d))?/.exec(id) ?? [];
	if (family) {
		const name = `${family[0]?.toUpperCase()}${family.slice(1)}`;
		return `${name} ${minor ? `${major}.${minor}` : major}`;
	}
	const [, version, kind] = /^gpt-([\d.]+)-([a-z]+)$/.exec(id) ?? [];
	if (kind) {
		return `GPT-${version} ${kind[0]?.toUpperCase()}${kind.slice(1)}`;
	}
	return id;
}

/** Numbers a release sorts by: "claude-opus-5-6" is 5.06. */
function releaseOf(id: string): number {
	const [, major, minor = "0"] =
		/^claude-[a-z]+-(\d+)(?:-(\d{1,2})(?!\d))?/.exec(id) ?? [];
	return Number(major ?? 0) + Number(minor) / 100;
}

/** Whether a session on `running` runs this choice. Claude's names stand for the newest release. */
export function isModel(choice: { id: string }, running: string): boolean {
	if (running === choice.id) return true;
	const family = `claude-${choice.id}-`;
	if (!running.startsWith(family)) return false;
	const known = getAgentModelSupport("claude")?.models ?? [];
	return known.every(
		({ id }) => !id.startsWith(family) || releaseOf(id) <= releaseOf(running),
	);
}

/** The models to pick from, with the one that runs now first when it's an older one. */
export function choicesWith(
	agentId: AgentId,
	running: string | null,
): ModelChoice[] {
	const choices = modelChoices(agentId);
	if (!running || choices.some((choice) => isModel(choice, running))) {
		return choices;
	}
	const efforts = choices[0]?.efforts ?? [];
	return [{ id: running, name: modelName(running), efforts }, ...choices];
}

export interface Permission {
	id: string;
	/** Its row in Codex's `/permissions`. Claude's modes come round with Shift+Tab. */
	row?: string;
}

export const PERMISSIONS: Record<AgentId, readonly Permission[]> = {
	claude: [
		{ id: "plan" },
		{ id: "default" },
		{ id: "acceptEdits" },
		{ id: "auto" },
		{ id: "bypassPermissions" },
	],
	codex: [
		{ id: "read", row: "Read Only" },
		{ id: "ask", row: "Ask for approval" },
		{ id: "auto", row: "Approve for me" },
		{ id: "full", row: "Full Access" },
	],
};
