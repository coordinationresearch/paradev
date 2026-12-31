import type { FleetSaid } from "shared/types/fleet-said";
import { z } from "zod";
import { runHook } from "./run-hook";

const TIMEOUT_MS = 15_000;

const saidSchema = z.object({
	v: z.literal(1),
	rows: z.record(
		z.string(),
		z.object({
			kind: z.enum(["stop", "submit", "failed"]),
			at: z.number(),
			line: z.string(),
			asked: z.string(),
			asked_at: z.number().nullable(),
			asks: z
				.array(
					z.object({
						n: z.number(),
						title: z.string(),
						body: z.string(),
						rec: z.string(),
					}),
				)
				.optional()
				// A hook from before the numbers: its questions could be misnumbered.
				.catch(undefined),
			session: z.string().optional(),
			above: z.string().optional(),
			unverified: z.string().optional(),
			links: z
				.array(z.object({ title: z.string(), url: z.httpUrl() }))
				.optional()
				.catch(undefined),
		}),
	),
});

/** The hook's `said` line by workspace id. An older hook prints nothing. */
export function parseSaid(output: string): Record<string, FleetSaid> {
	const { rows } = saidSchema.parse(JSON.parse(output));
	return Object.fromEntries(
		Object.entries(rows).map(([id, { asked_at, ...said }]) => [
			id,
			{
				...said,
				at: said.at * 1000,
				...(asked_at !== null && { askedAt: asked_at * 1000 }),
			},
		]),
	);
}

/** What each agent on a Mac said last, and what the user last asked it. */
export async function readFleetSaid(hostId: string) {
	return parseSaid(await runHook(hostId, ["said"], TIMEOUT_MS));
}
