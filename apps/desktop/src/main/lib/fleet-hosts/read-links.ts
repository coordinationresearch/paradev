import type { FleetLink } from "shared/types/fleet-links";
import { z } from "zod";
import { runHook } from "./run-hook";

const TIMEOUT_MS = 30_000;

const linksSchema = z.object({
	v: z.literal(1),
	rows: z.array(
		z.object({
			from: z.string(),
			to: z.string(),
			at: z.number(),
			kind: z.enum(["mention", "message", "read", "named"]),
			text: z.string(),
		}),
	),
});

/** The hook's `links` line, oldest first. An older hook prints nothing. */
export function parseLinks(output: string): FleetLink[] {
	const { rows } = linksSchema.parse(JSON.parse(output));
	return rows.map((link) => ({ ...link, at: link.at * 1000 }));
}

/** How the sessions on a Mac referred to others lately. */
export async function readFleetLinks(hostId: string): Promise<FleetLink[]> {
	return parseLinks(await runHook(hostId, ["links"], TIMEOUT_MS));
}
