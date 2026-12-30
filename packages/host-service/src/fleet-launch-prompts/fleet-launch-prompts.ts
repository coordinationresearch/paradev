import type { EventBus } from "../events";
import type {
	TerminalAgentBinding,
	TerminalAgentStore,
} from "../terminal-agents";

interface Launch {
	workspaceId: string;
	prompt: string;
	/** What runs it, when it starts at once: not behind a setup script. */
	agentId: string | null;
	keptAt: number;
	agentSessionId?: string;
}

/** What each agent was started with, for the chat view to show until the agent's own file has it. */
export function createLaunchPrompts(most: number, now = Date.now) {
	/** By terminal, the newest last. */
	const launches = new Map<string, Launch>();

	const isOver = (launch: Launch, binding: TerminalAgentBinding | undefined) =>
		binding?.lastEventType === "Stop" ||
		binding?.endedAt !== undefined ||
		(launch.agentSessionId !== undefined &&
			binding?.agentSessionId !== launch.agentSessionId);

	return {
		keep(
			terminalId: string,
			workspaceId: string,
			prompt: string | null,
			agentId: string | null = null,
		) {
			if (!prompt) return;
			launches.delete(terminalId);
			launches.set(terminalId, { workspaceId, prompt, agentId, keptAt: now() });
			for (const oldest of launches.keys()) {
				if (launches.size <= most) return;
				launches.delete(oldest);
			}
		},
		get(terminalId: string, workspaceId: string): string | null {
			const launch = launches.get(terminalId);
			return launch?.workspaceId === workspaceId ? launch.prompt : null;
		},
		/** The agent that was just started here. Its age, not its time: the reader is on another Mac's clock. */
		starting(terminalId: string, workspaceId: string) {
			const launch = launches.get(terminalId);
			if (launch?.workspaceId !== workspaceId || !launch.agentId) return null;
			const { agentId, prompt, keptAt } = launch;
			return { agentId, prompt, ageMs: now() - keptAt };
		},
		forget(terminalId: string) {
			launches.delete(terminalId);
		},
		/** Forgets each prompt once its turn, agent or terminal ends, or its agent moves to another conversation. */
		follow(
			store: Pick<TerminalAgentStore, "get" | "on" | "off">,
			eventBus: Pick<EventBus, "onTerminalLifecycle">,
		): () => void {
			const onChange = (workspaceId: string) => {
				for (const [terminalId, launch] of launches) {
					if (launch.workspaceId !== workspaceId) continue;
					const binding = store.get(terminalId);
					if (isOver(launch, binding)) launches.delete(terminalId);
					else launch.agentSessionId ??= binding?.agentSessionId;
				}
			};
			store.on("change", onChange);
			const stopLifecycle = eventBus.onTerminalLifecycle((event) => {
				if (event.eventType === "exit") launches.delete(event.terminalId);
			});
			return () => {
				stopLifecycle();
				store.off("change", onChange);
			};
		},
	};
}

export const launchPrompts = createLaunchPrompts(50);
