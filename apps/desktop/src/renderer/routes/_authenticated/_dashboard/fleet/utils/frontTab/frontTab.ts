import type { Tab, WorkspaceState } from "@superset/panes";
import { agentRunState } from "@superset/shared/agent-status";

/** A live terminal from the workspace's `terminal.list`. */
export interface LiveTerminal {
	terminalId: string;
	title?: string | null;
}

/** The fields of ParaDev's agent binding this rule reads. */
export interface AgentBinding {
	terminalId: string;
	lastEventAt: number;
	lastEventType: string;
	endedAt?: number | null;
}

export interface FrontTabRules {
	promptTitle: RegExp;
	setupTab: string;
}

export interface FrontPane {
	tabId: string;
	paneId: string;
}

type Kind = "working" | "agent" | "running" | "idle" | "other";

/** Whether this is the tab the workspace's setup runs in. */
export function isSetupTab(tab: Tab<unknown>, setupTab: string): boolean {
	if (tab.titleOverride === setupTab) return true;
	const panes = Object.values(tab.panes);
	return panes.length === 1 && panes[0]?.titleOverride === setupTab;
}

/**
 * The pane to bring to the front when a workspace opens, or null to leave it
 * (decisions 3 and 4, tidy's `focus_target`). The front tab stays when it
 * holds a pane that isn't a terminal, an agent, or a terminal running
 * something, unless it is the setup tab. Otherwise the pane of a live agent
 * on another tab comes forward, a working one first, then the one heard from
 * last; with no agent, a terminal running something.
 */
export function frontTab({
	layout,
	terminals,
	bindings,
	rules,
}: {
	layout: WorkspaceState<unknown>;
	terminals: readonly LiveTerminal[];
	bindings: Iterable<AgentBinding>;
	rules: FrontTabRules;
}): FrontPane | null {
	const live = new Map(terminals.map((t) => [t.terminalId, t]));
	const agents = new Map<string, AgentBinding>();
	for (const binding of bindings) {
		if (binding.endedAt == null && live.has(binding.terminalId)) {
			agents.set(binding.terminalId, binding);
		}
	}

	const kindOf = (
		pane: Tab<unknown>["panes"][string],
		onSetupTab: boolean,
	): Kind => {
		if (pane.kind !== "terminal") return "other";
		const { terminalId } = pane.data as { terminalId?: string };
		if (!terminalId) return "idle";
		const agent = agents.get(terminalId);
		if (agent) {
			return agentRunState(agent.lastEventType) === "working"
				? "working"
				: "agent";
		}
		const title = live.get(terminalId)?.title?.trim();
		if (!title || onSetupTab || rules.promptTitle.test(title)) return "idle";
		return "running";
	};

	const front = layout.tabs.find((tab) => tab.id === layout.activeTabId);
	if (front && !isSetupTab(front, rules.setupTab)) {
		const holds = Object.values(front.panes).some(
			(pane) => kindOf(pane, false) !== "idle",
		);
		if (holds) return null;
	}

	let best: { pane: FrontPane; rank: number; heard: number } | null = null;
	for (const tab of layout.tabs) {
		if (tab === front) continue;
		const onSetupTab = isSetupTab(tab, rules.setupTab);
		for (const pane of Object.values(tab.panes)) {
			const kind = kindOf(pane, onSetupTab);
			if (kind !== "working" && kind !== "agent" && kind !== "running") {
				continue;
			}
			const rank = kind === "working" ? 0 : kind === "agent" ? 1 : 2;
			const { terminalId } = pane.data as { terminalId: string };
			const heard = agents.get(terminalId)?.lastEventAt ?? 0;
			if (
				!best ||
				rank < best.rank ||
				(rank === best.rank && rank < 2 && heard > best.heard)
			) {
				best = { pane: { tabId: tab.id, paneId: pane.id }, rank, heard };
			}
		}
	}
	return best?.pane ?? null;
}

/**
 * Whether every live agent terminal the lists name, other than one upstream
 * keeps hidden ("keep running"), has a pane in one of the layouts: upstream's
 * reconcile has added their tabs, so the front-tab decision can see them.
 */
export function agentsHavePanes({
	layouts,
	terminals,
	bindings,
	isHidden,
}: {
	layouts: readonly WorkspaceState<unknown>[];
	terminals: readonly LiveTerminal[];
	bindings: Iterable<AgentBinding>;
	isHidden: (terminalId: string) => boolean;
}): boolean {
	const live = new Set(terminals.map((t) => t.terminalId));
	const inPanes = new Set<string>();
	for (const layout of layouts) {
		for (const tab of layout.tabs) {
			for (const pane of Object.values(tab.panes)) {
				const { terminalId } = (pane.data ?? {}) as { terminalId?: string };
				if (pane.kind === "terminal" && terminalId) inPanes.add(terminalId);
			}
		}
	}
	for (const binding of bindings) {
		const id = binding.terminalId;
		if (binding.endedAt != null || !live.has(id) || isHidden(id)) continue;
		if (!inPanes.has(id)) return false;
	}
	return true;
}
