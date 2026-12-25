import { readFile, realpath, stat } from "node:fs/promises";
import { connect } from "node:net";
import { homedir } from "node:os";
import { join, sep } from "node:path";
import { getImageMimeType } from "shared/file-types";
import { z } from "zod";

/** Fleet's launcher answers here, only on the Mac that runs it. */
const SOCKET = join(homedir(), ".local/state/paradev-launcher/rules.sock");
/** Where the launcher keeps its copies of screenshots. Nothing outside it is read. */
const ATTACHMENTS = join(
	homedir(),
	"Library/Caches/com.example.paradev-launcher/attachments",
);
const VERSION = 1;
const TIMEOUT_MS = {
	route: 400,
	shots: 1500,
	note: 400,
	guess: 7000,
	// Opening on another Mac goes over ssh.
	"open-action": 90_000,
};
const MAX_REPLY_CHARS = 1024 * 1024;
const MAX_SHOT_BYTES = 25 * 1024 * 1024;

export const fleetLaunchRequest = z.discriminatedUnion("op", [
	z.object({
		op: z.literal("route"),
		from: z.string().nullable(),
		project: z.string().nullable(),
	}),
	z.object({ op: z.literal("shots"), skip: z.array(z.string()) }),
	z.object({
		op: z.literal("note"),
		used: z.array(z.string()).optional(),
		placed: z.object({ hostId: z.string(), workspace: z.string() }).optional(),
	}),
	z.object({
		op: z.literal("guess"),
		prompt: z.string(),
		shots: z.array(z.string()),
	}),
	z.object({
		op: z.literal("open-action"),
		hostId: z.string(),
		workspace: z.string(),
		id: z.string(),
	}),
]);
export type FleetLaunchRequest = z.infer<typeof fleetLaunchRequest>;

const mac = z.object({
	hostId: z.string(),
	label: z.string(),
	from: z.string(),
	fromLabel: z.string(),
	why: z.string(),
});
export type FleetLaunchMac = z.infer<typeof mac>;

const answered = z.object({ v: z.literal(VERSION), ok: z.literal(true) });
const routeReply = answered.extend({
	can: z.array(z.string()),
	mac: mac.nullable(),
});
const shotsReply = answered.extend({
	shots: z.array(
		z.object({
			name: z.string(),
			path: z.string(),
			app: z.string().nullable(),
			bundleId: z.string().nullable(),
		}),
	),
});
const noteReply = answered.extend({ placed: z.boolean() });
const guessReply = answered.extend({
	project: z.object({ id: z.string(), name: z.string() }).nullable(),
	sure: z.boolean(),
	source: z.string(),
});

const openActionReply = answered.extend({ opened: z.boolean() });

type OfferedShot = z.infer<typeof shotsReply>["shots"][number];

export interface FleetShot {
	name: string;
	app: string | null;
	bundleId: string | null;
	type: string;
	/** The image's bytes, in base64. */
	data: string;
}

export type FleetLaunchReply =
	| { op: "route"; can: string[]; mac: FleetLaunchMac | null }
	| { op: "shots"; shots: FleetShot[] }
	| { op: "note"; placed: boolean }
	| {
			op: "guess";
			project: { id: string; name: string } | null;
			sure: boolean;
			source: string;
	  }
	| { op: "open-action"; opened: boolean };

/** Sends one line and reads one back; null when that fails or takes too long. */
function askLine(
	socketPath: string,
	line: string,
	timeoutMs: number,
): Promise<string | null> {
	return new Promise((resolve) => {
		const socket = connect(socketPath);
		let received = "";
		const finish = (answer: string | null) => {
			clearTimeout(timer);
			socket.destroy();
			resolve(answer);
		};
		const timer = setTimeout(() => finish(null), timeoutMs);
		socket.setEncoding("utf8");
		socket.on("connect", () => socket.write(`${line}\n`));
		socket.on("data", (chunk) => {
			received += chunk;
			const end = received.indexOf("\n");
			if (end >= 0) finish(received.slice(0, end));
			else if (received.length > MAX_REPLY_CHARS) finish(null);
		});
		socket.on("error", () => finish(null));
		socket.on("close", () => finish(null));
	});
}

async function readShot(
	{ name, path, app, bundleId }: OfferedShot,
	folder: string,
): Promise<FleetShot | null> {
	try {
		// Both resolved, so neither ".." nor a link leads out of the folder.
		const file = await realpath(path);
		if (!file.startsWith(`${await realpath(folder)}${sep}`)) return null;
		const { size } = await stat(file);
		if (size > MAX_SHOT_BYTES) return null;
		return {
			name,
			app,
			bundleId,
			type: getImageMimeType(file) ?? "application/octet-stream",
			data: (await readFile(file)).toString("base64"),
		};
	} catch {
		return null;
	}
}

/**
 * One question to the launcher. Null whenever it can't answer in time, so the
 * overlay behaves as it does without a launcher.
 */
export async function askFleetLaunch(
	request: FleetLaunchRequest,
	{
		// For checks against a launcher started by hand.
		socket = process.env.FLEET_LAUNCH_SOCKET || SOCKET,
		attachments = ATTACHMENTS,
		timeoutMs = TIMEOUT_MS[request.op],
	} = {},
): Promise<FleetLaunchReply | null> {
	const line = await askLine(
		socket,
		JSON.stringify({ v: VERSION, ...request }),
		timeoutMs,
	);
	if (line === null) return null;
	try {
		const reply: unknown = JSON.parse(line);
		switch (request.op) {
			case "route": {
				const { can, mac } = routeReply.parse(reply);
				return { op: "route", can, mac };
			}
			case "shots": {
				const { shots } = shotsReply.parse(reply);
				const read = await Promise.all(
					shots.map((shot) => readShot(shot, attachments)),
				);
				return { op: "shots", shots: read.filter((shot) => shot !== null) };
			}
			case "note":
				return { op: "note", placed: noteReply.parse(reply).placed };
			case "guess": {
				const { project, sure, source } = guessReply.parse(reply);
				return { op: "guess", project, sure, source };
			}
			case "open-action":
				return {
					op: "open-action",
					opened: openActionReply.parse(reply).opened,
				};
		}
	} catch {
		return null;
	}
}
