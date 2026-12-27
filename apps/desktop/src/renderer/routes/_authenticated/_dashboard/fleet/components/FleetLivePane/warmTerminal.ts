/**
 * Whether a terminal's pane may attach without the hold: a FleetLivePane let
 * it attach in this window and the runtime registry still has it. The
 * registry alone counts title subscriptions made before any attach; the set
 * alone misses a runtime the registry evicted since.
 */
export function warmTerminal(
	terminalId: string,
	attachedHere: ReadonlySet<string>,
	registryHas: (terminalId: string) => boolean,
): boolean {
	return attachedHere.has(terminalId) && registryHas(terminalId);
}
