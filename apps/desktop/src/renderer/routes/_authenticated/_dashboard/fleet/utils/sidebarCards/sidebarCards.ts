import type { SidebarCardEntry } from "renderer/components/SidebarCardSlot";

/**
 * The fork's card slot shows only a failed payment. Setup scripts (agents
 * write them in the repos that need one), promos, release notes (the fork has
 * no auto-update) and the hiring card are dropped, and so is any card
 * upstream adds later until its id is listed here.
 */
function needsAction(id: string): boolean {
	return id === "payment-failed";
}

export function fleetSidebarCards(
	entries: (SidebarCardEntry | null)[],
): (SidebarCardEntry | null)[] {
	return entries.map((entry) =>
		entry && needsAction(entry.id) ? entry : null,
	);
}
