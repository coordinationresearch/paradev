import { useCallback, useEffect, useRef, useState } from "react";
import type { ModelPick } from "../../utils/modelCommands";

interface HeldPick {
	presetId: string;
	/** Gone once it is set: from then on only the agent follows the host. */
	model?: Pick<ModelPick, "modelId" | "effort">;
	/** Not picked with "/", so it leaves the cloud's own default alone. */
	carried?: true;
}

/**
 * Fleet: holds a "/" model pick for this opening of the new-session prompt.
 * Each host has its own agent ids and lists them only once it answers, so the
 * pick is kept by preset, set when the agents are there, and carried to the
 * next host, as is an agent chosen any other way. `waiting` is true while a
 * send would miss it.
 */
export function useFleetModelPick({
	opening,
	host,
	agents,
	agentsReady,
	selectedAgentId,
	selectAgent,
	setModel,
}: {
	/** Changes when the prompt opens, closes or starts over, which ends the pick. */
	opening: string;
	/** The launch host, or null where its agent isn't carried from or to. */
	host: string | null;
	/** The launch host's agents, whole once `agentsReady`. */
	agents: readonly { id: string; presetId: string }[];
	agentsReady: boolean;
	selectedAgentId: string;
	selectAgent: (agentId: string) => void;
	setModel: (modelId: string, effort: string | undefined) => void;
}) {
	const [pickHeld, setHeld] = useState<HeldPick | null>(null);
	const held = host === null && pickHeld?.carried ? null : pickHeld;
	const set = useRef({ selectAgent, setModel });
	set.current = { selectAgent, setModel };

	const [openedAs, setOpenedAs] = useState(opening);
	if (openedAs !== opening) {
		setOpenedAs(opening);
		setHeld(null);
	}

	const [shown, setShown] = useState<{ host: string; presetId: string }>();
	const live = openedAs === opening ? held : null;
	const onShow = agentsReady
		? agents.find(({ id }) => id === selectedAgentId)?.presetId
		: undefined;
	const pending = live?.model !== undefined;
	const presetId = pending ? undefined : (live?.presetId ?? onShow);
	if (host !== null && shown && shown.host !== host) {
		setShown({ ...shown, host });
		if (!live) setHeld({ presetId: shown.presetId, carried: true });
	} else if (host !== null && presetId && presetId !== shown?.presetId) {
		setShown({ host, presetId });
	}

	useEffect(() => {
		if (!held || !agentsReady) return;
		const matching = agents.filter(
			({ presetId }) => presetId === held.presetId,
		);
		const [first] = matching;
		if (!first) return;
		if (!matching.some(({ id }) => id === selectedAgentId)) {
			set.current.selectAgent(first.id);
			return;
		}
		if (!held.model) return;
		set.current.setModel(held.model.modelId, held.model.effort);
		setHeld({ presetId: held.presetId });
	}, [held, agents, agentsReady, selectedAgentId]);

	const pick = useCallback(
		({ presetId, modelId, effort }: ModelPick) =>
			setHeld({ presetId, model: { modelId, effort } }),
		[],
	);
	const forget = useCallback(() => setHeld(null), []);
	const waiting =
		held !== null &&
		(!agentsReady ||
			(agents.some(({ presetId }) => presetId === held.presetId) &&
				(held.model !== undefined ||
					!agents.some(
						({ id, presetId }) =>
							id === selectedAgentId && presetId === held.presetId,
					))));
	return { pick, forget, waiting };
}
