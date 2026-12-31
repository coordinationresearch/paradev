/** One time a session referred to another. */
export interface FleetLink {
	/** Workspace IDs. */
	from: string;
	to: string;
	/** In epoch ms. */
	at: number;
	/** The user's "@", an agent's message, an agent's look, or a link in an agent's reply. */
	kind: "mention" | "message" | "read" | "named";
	/** The user's words around the "@", or the message; "" for the others. */
	text: string;
}
