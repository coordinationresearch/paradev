import type { SidebarCardEntry } from "renderer/components/SidebarCardSlot";

/**
 * The fork's card slot shows only cards that need action: a failed payment
 * and a project's missing setup script. Promos, release notes (the fork has
 * no auto-update) and the hiring card are dropped, and so is any card
 * upstream adds later until its id is listed here.
 */
function needsAction(id: string): boolean {
	return id === "payment-failed" || id.startsWith("setup-script:");
}

export function fleetSidebarCards(
	entries: (SidebarCardEntry | null)[],
): (SidebarCardEntry | null)[] {
	return entries.map((entry) =>
		entry && needsAction(entry.id) ? entry : null,
	);
}
