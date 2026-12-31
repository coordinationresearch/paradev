import { getAgentEfforts } from "@superset/shared/agent-models";

/** The two agents "/" names models of, and the names Fleet's launcher lists. */
export const CLAUDE_MODELS = ["Fable", "Opus", "Sonnet", "Haiku"];
export const CODEX_MODELS = ["Astra", "Sol", "Terra", "Luna"];
/** The efforts both CLIs take, as the launcher spells them. */
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];

interface PickAgent {
	id: string;
	presetId: string;
	models: readonly { id: string; label: string }[];
}

export interface ModelPick {
	/** "Sonnet", or "Sonnet High" with an effort. */
	title: string;
	/** The release a Codex name stands for, such as "GPT-6.3". */
	release?: string;
	agentId: string;
	presetId: string;
	modelId: string;
	effort?: string;
}

const versionOf = (id: string) =>
	(/^gpt-(\d+(?:\.\d+)*)-/.exec(id)?.[1] ?? "").split(".").map(Number);

function isNewer(a: string, b: string): boolean {
	const [left, right] = [versionOf(a), versionOf(b)];
	for (let part = 0; part < Math.max(left.length, right.length); part++) {
		const step = (left[part] ?? 0) - (right[part] ?? 0);
		if (step !== 0) return step > 0;
	}
	return false;
}

/** The listed id ending in the name with the highest version, whatever the list's order. */
function newestCodex(models: PickAgent["models"], name: string) {
	const family = new RegExp(`^gpt-\\d+(?:\\.\\d+)*-${name.toLowerCase()}$`);
	return models
		.filter((model) => family.test(model.id))
		.reduce<string | null>(
			(best, { id }) => (best === null || isNewer(id, best) ? id : best),
			null,
		);
}

/**
 * Fleet: the models "/" picks in the new-session prompt (the user,
 * 2026-12-22), each followed by itself with every effort. Claude's names are
 * the CLI's aliases, which follow the newest release; Codex's stand for the
 * newest release the agent lists. The selected agent wins when two share a preset.
 */
export function modelPicks(
	agents: readonly PickAgent[],
	selectedAgentId: string,
): ModelPick[] {
	const agentOf = (presetId: string) => {
		const matching = agents.filter((agent) => agent.presetId === presetId);
		return (
			matching.find((agent) => agent.id === selectedAgentId) ?? matching[0]
		);
	};
	const withEfforts = (pick: ModelPick): ModelPick[] => [
		pick,
		...getAgentEfforts(pick.presetId, pick.modelId)
			.filter((effort) => EFFORTS.includes(effort.id))
			.map((effort) => ({
				...pick,
				title: `${pick.title} ${effort.label}`,
				effort: effort.id,
			})),
	];
	const claude = agentOf("claude");
	const codex = agentOf("codex");
	return [
		...(claude
			? CLAUDE_MODELS.map((title) => ({
					title,
					agentId: claude.id,
					presetId: claude.presetId,
					modelId: title.toLowerCase(),
				}))
			: []),
		...(codex
			? CODEX_MODELS.flatMap((title) => {
					const modelId = newestCodex(codex.models, title);
					if (!modelId) return [];
					return {
						title,
						release: `GPT-${versionOf(modelId).join(".")}`,
						agentId: codex.id,
						presetId: codex.presetId,
						modelId,
					};
				})
			: []),
	].flatMap(withEfforts);
}
