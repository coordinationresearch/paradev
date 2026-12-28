interface MoveHost {
	name: string;
	key: string;
	takes: "daily" | "worker" | "rented" | null;
}

/**
 * The Macs a session on `hostId` can move to, as Fleet's move command allows:
 * a rented Mac takes sessions only from the daily one, and sends none itself.
 */
export function moveTargets<Host extends MoveHost>(
	hosts: Record<string, Host>,
	hostId: string,
): Host[] {
	const from = hosts[hostId]?.takes;
	if (from === "rented") return [];
	return Object.entries(hosts)
		.filter(
			([id, { takes }]) =>
				id !== hostId && takes && (takes !== "rented" || from === "daily"),
		)
		.map(([, host]) => host);
}
