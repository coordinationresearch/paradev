import type { PromptInputCommand } from "@superset/chat-ui/PromptInput";
import { useEffect, useMemo, useRef } from "react";
import {
	getPresetIcon,
	useIsDarkTheme,
} from "renderer/assets/app-icons/preset-icons";
import { type ModelPick, modelPicks } from "../../utils/modelCommands";

interface CommandAgent {
	id: string;
	presetId: string;
	iconId: string;
	label: string;
	models: readonly { id: string; label: string }[];
	/** Names the host and agent the catalog is for, once there is one to ask. */
	catalogKey?: string;
	load?: () => void;
}

/** Fleet: the "/" list of models in the new-session prompt, which sets the model pill. */
export function useFleetModelCommands({
	agents,
	selectedAgentId,
	prompt,
	onPick,
}: {
	agents: readonly CommandAgent[];
	selectedAgentId: string;
	prompt: string;
	onPick: (pick: ModelPick) => void;
}): PromptInputCommand[] {
	const isDark = useIsDarkTheme();
	const pick = useRef(onPick);
	pick.current = onPick;
	const picks = useMemo(
		() => modelPicks(agents, selectedAgentId),
		[agents, selectedAgentId],
	);

	// Only the selected agent has listed its models; a "/" may name another's newest.
	const latest = useRef(agents);
	latest.current = agents;
	const asksForModel = /(^|\s)\//.test(prompt);
	const codexCatalogs = agents
		.flatMap(({ presetId, catalogKey }) =>
			presetId === "codex" && catalogKey ? [catalogKey] : [],
		)
		.join("\n");
	useEffect(() => {
		if (!asksForModel || !codexCatalogs) return;
		for (const agent of latest.current)
			if (agent.presetId === "codex") agent.load?.();
	}, [asksForModel, codexCatalogs]);

	return useMemo(
		() =>
			picks.map((entry) => {
				const agent = agents.find(({ id }) => id === entry.agentId);
				const icon = getPresetIcon(agent?.iconId ?? entry.presetId, isDark);
				return {
					id: `fleet-model:${entry.title}`,
					title: entry.title,
					hint: entry.release,
					group: agent?.label,
					icon: icon ? (
						<img alt="" className="size-4 object-contain" src={icon} />
					) : undefined,
					inline: true,
					typed: "model",
					variant: entry.effort !== undefined,
					onSelect: () => pick.current(entry),
				};
			}),
		[picks, agents, isDark],
	);
}
