// Fleet: direct Mac-to-Mac connections, with ParaDev's relay as the backup.

export type DirectState =
	| "off"
	| "connecting"
	| "verifying"
	| "up"
	| "suspect"
	| "down";

/** One Mac's direct route, as main pushes it to each window. */
export interface DirectRoute {
	/** `<organizationId>:<machineId>`, as in the relay's `/hosts/<key>`. */
	routingKey: string;
	state: DirectState;
	/** The local gateway; null unless the link has been up. */
	port: number | null;
	capability: string | null;
}

export interface DirectTable {
	/** False when the switch is off: windows then never ask for a link. */
	enabled: boolean;
	/** Host ids a link may be asked for. */
	hostIds: string[];
	routes: DirectRoute[];
}

/** Carries the capability to the gateway, and the gateway's verdict back. */
export const DIRECT_HEADER = "x-fleet-direct";
export const DIRECT_PROTOCOL = "fleet-direct";
/** Nothing reached the host, so the relay may run the request. */
export const DIRECT_NOT_SENT = "not-sent";
/** The host may have run it, so nobody may repeat it. */
export const DIRECT_LOST = "lost";
