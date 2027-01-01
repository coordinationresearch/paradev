import type { WaitingMessage } from "shared/types/waiting-messages";

/**
 * What the notice of a message that wasn't sent should be: "none" while there
 * is nothing to say, "over" once the user archived its session after it was held,
 * "copy" when its terminal is gone and its box with it, or else "open".
 */
export function heldNotice(
	{
		status,
		why,
		changedAt,
		isNoticed,
	}: Pick<WaitingMessage, "status" | "why" | "changedAt" | "isNoticed">,
	{
		archivedAt,
		isTerminalGone,
	}: { archivedAt: number | null; isTerminalGone: boolean },
): "none" | "over" | "copy" | "open" {
	if (status !== "held" || isNoticed) return "none";
	if (archivedAt !== null && archivedAt > changedAt) return "over";
	return why === "closed" || isTerminalGone ? "copy" : "open";
}
