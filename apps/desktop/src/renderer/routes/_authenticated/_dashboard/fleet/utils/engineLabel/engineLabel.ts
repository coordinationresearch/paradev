import { AGENT_LABELS } from "@superset/shared/agent-command";

export function engineLabel(engine: string | undefined): string | undefined {
	return engine && Object.hasOwn(AGENT_LABELS, engine)
		? AGENT_LABELS[engine as keyof typeof AGENT_LABELS]
		: engine;
}
