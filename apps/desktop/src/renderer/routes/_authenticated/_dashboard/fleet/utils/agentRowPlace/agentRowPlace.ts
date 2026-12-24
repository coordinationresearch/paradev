import type { AgentTreeRow } from "../agentTree";

/**
 * Where a row opens. What the workspace on screen already shows opens there,
 * so one terminal never shows twice.
 */
export function agentRowPlace(
	row: Pick<AgentTreeRow, "kind" | "current" | "chatSessionId">,
): "link" | "workspace" | "pane" {
	if (row.kind === "run") return "link";
	if (!row.current) return "pane";
	return row.kind === "agent" || row.chatSessionId ? "workspace" : "pane";
}
