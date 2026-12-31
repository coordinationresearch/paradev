import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";

const run = promisify(execFile);
/** The app's own command. It answers only on a Mac where the app runs. */
const APP = join(homedir(), ".local/bin/community");
/** The closest first. */
const CIRCLES = ["best-friends", "close-friends", "friends", "acquaintances"];
const TIMEOUT_MS = 10_000;

const circleSchema = z.object({
	people: z.array(z.object({ personID: z.string(), name: z.string() })),
});

export interface FleetPerson {
	id: string;
	name: string;
}

async function askApp(circle: string): Promise<string> {
	const { stdout } = await run(APP, ["people", "--circle", circle, "--json"], {
		timeout: TIMEOUT_MS,
		maxBuffer: 4 * 1024 * 1024,
	});
	return stdout;
}

/** The people in the app's Circles, the closest first. Throws when the app can't be asked. */
export async function readFleetPeople(ask = askApp): Promise<FleetPerson[]> {
	const circles = await Promise.all(
		CIRCLES.map(async (circle) =>
			circleSchema.parse(JSON.parse(await ask(circle))),
		),
	);
	const byId = new Map<string, FleetPerson>();
	for (const { personID, name } of circles.flatMap((circle) => circle.people)) {
		if (name.trim() && !byId.has(personID))
			byId.set(personID, { id: personID, name: name.trim() });
	}
	return [...byId.values()];
}
