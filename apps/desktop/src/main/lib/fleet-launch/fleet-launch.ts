import { readFile, realpath, stat } from "node:fs/promises";
import { connect } from "node:net";
import { homedir } from "node:os";
import { join, sep } from "node:path";
import { getImageMimeType } from "shared/file-types";
import { z } from "zod";
import { wordsHash } from "../fleet-actions/fleet-words";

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
	rank: 400,
	// Opening on another Mac goes over ssh.
	"open-action": 90_000,
	// The app gets 30 s to say that it went, also over ssh.
	"open-send": 90_000,
	"open-hide": 5_000,
	"open-words": 5_000,
	// It checks the screen on that Mac first, and allows that 160 s.
	answer: 180_000,
};
const MAX_REPLY_CHARS = 1024 * 1024;
const MAX_SHOT_BYTES = 25 * 1024 * 1024;

/** The item a press is for, as the board named it. */
const pressedItem = {
	hostId: z.string(),
	workspace: z.string(),
	id: z.string(),
};

/** The question a press answers, as the board showed it. */
const pressedAsk = {
	op: z.literal("answer"),
	hostId: z.string(),
	workspace: z.string(),
	terminal: z.string(),
	id: z.string(),
	hash: z.string(),
};

export const fleetLaunchRequest = z.discriminatedUnion("op", [
	z.object({
		op: z.literal("route"),
		from: z.string().nullable(),
		project: z.string().nullable(),
		prompt: z.string().optional(),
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
	z.object({ op: z.literal("rank"), prompt: z.string() }),
	z.object({
		op: z.literal("open-action"),
		...pressedItem,
		/** From a card, which has the words already: a message opens in the app at once. */
		inApp: z.literal(true).optional(),
	}),
	z.object({
		op: z.literal("open-send"),
		...pressedItem,
		/** The hash of the words the user saw, so the words themselves can't get in here. */
		words: wordsHash,
	}),
	z.object({
		op: z.literal("open-hide"),
		...pressedItem,
		/** This showing of a card went. Without it the user closed the words himself. */
		visit: z.string().max(64).optional(),
	}),
	/** A card shows this item, so the launcher keeps its words in the file. */
	z.object({
		op: z.literal("open-words"),
		...pressedItem,
		/** The user just came to it, so it may take the place of another item's words. */
		take: z.literal(true).optional(),
		/** Names this showing of the card, for the `open-hide` as it goes. */
		visit: z.string().max(64).optional(),
	}),
	z.discriminatedUnion("action", [
		z.object({ ...pressedAsk, action: z.literal("take") }),
		z.object({
			...pressedAsk,
			action: z.literal("suggested"),
			set: z.string(),
			n: z.int().min(1).max(3),
			text: z.string(),
			/** The user had it open for editing, so the text is the user's. */
			edited: z.boolean(),
		}),
	]),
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
	/** The prompt names one of the user's own Macs. */
	named: z.boolean().optional(),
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
const project = z.object({ id: z.string(), name: z.string() });
const guessReply = answered.extend({
	project: project.nullable(),
	sure: z.boolean(),
	source: z.string(),
});
const rankReply = answered.extend({ projects: z.array(project) });

const openActionReply = answered.extend({ opened: z.boolean() });
const answerReply = answered.extend({
	sent: z.boolean(),
	why: z.string().nullish(),
	uncertain: z.boolean().nullish(),
});
const refusedReply = z.object({ ok: z.literal(false) });
/** These two replies may leave out their version. */
const wordsAnswered = answered.partial({ v: true });
const openSendReply = wordsAnswered.extend({
	result: z.enum([
		"sent",
		"sending",
		"changed",
		"refused",
		"unsure",
		"already",
	]),
});
const openWordsReply = wordsAnswered.extend({ words: z.boolean() });
/** What came of a press on "Yes, send". */
export type FleetSendWordsResult = z.infer<typeof openSendReply>["result"];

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
	| { op: "route"; can: string[]; mac: FleetLaunchMac | null; named?: boolean }
	| { op: "shots"; shots: FleetShot[] }
	| { op: "note"; placed: boolean }
	| {
			op: "guess";
			project: { id: string; name: string } | null;
			sure: boolean;
			source: string;
	  }
	| { op: "rank"; projects: { id: string; name: string }[] }
	| { op: "open-action"; opened: boolean }
	| { op: "open-send"; result: FleetSendWordsResult }
	| { op: "open-hide" }
	/** False for an item with no words to show. */
	| { op: "open-words"; words: boolean }
	| FleetAnswerReply;

export interface FleetAnswerReply {
	op: "answer";
	sent: boolean;
	why: string | null;
	/** It may have arrived. */
	uncertain: boolean;
}

interface Asked {
	/** Null when that fails or takes too long. */
	line: string | null;
	/** The launcher may have read the request. */
	reached: boolean;
}

/** Sends one line and reads one back. */
function askLine(
	socketPath: string,
	line: string,
	timeoutMs: number,
): Promise<Asked> {
	return new Promise((resolve) => {
		const socket = connect(socketPath);
		let received = "";
		let reached = false;
		const finish = (line: string | null) => {
			clearTimeout(timer);
			socket.destroy();
			resolve({ line, reached });
		};
		const timer = setTimeout(() => finish(null), timeoutMs);
		socket.setEncoding("utf8");
		socket.on("connect", () => {
			reached = true;
			socket.write(`${line}\n`);
		});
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

function parseLine(line: string | null): unknown {
	try {
		return JSON.parse(line ?? "null");
	} catch {
		return null;
	}
}

/** A press the launcher took without a clear word back may have gone through. */
function readAnswer({ line, reached }: Asked): FleetAnswerReply | null {
	if (!reached) return null;
	const reply = parseLine(line);
	if (refusedReply.safeParse(reply).success) return null;
	const { data } = answerReply.safeParse(reply);
	if (!data) return { op: "answer", sent: false, why: null, uncertain: true };
	return {
		op: "answer",
		sent: data.sent,
		why: data.why ?? null,
		uncertain: data.uncertain === true,
	};
}

/** The same for words: only a launcher that never read the press surely sent nothing. */
function readSend({ line, reached }: Asked): FleetLaunchReply | null {
	if (!reached) return null;
	const reply = parseLine(line);
	if (refusedReply.safeParse(reply).success) {
		return { op: "open-send", result: "refused" };
	}
	const { data } = openSendReply.safeParse(reply);
	return { op: "open-send", result: data?.result ?? "unsure" };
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
	const asked = await askLine(
		socket,
		JSON.stringify({ v: VERSION, ...request }),
		timeoutMs,
	);
	if (request.op === "answer") return readAnswer(asked);
	if (request.op === "open-send") return readSend(asked);
	const { line } = asked;
	if (line === null) return null;
	try {
		const reply: unknown = JSON.parse(line);
		switch (request.op) {
			case "route": {
				const { can, mac, named } = routeReply.parse(reply);
				return { op: "route", can, mac, named };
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
			case "rank":
				return { op: "rank", projects: rankReply.parse(reply).projects };
			case "open-action":
				return {
					op: "open-action",
					opened: openActionReply.parse(reply).opened,
				};
			case "open-hide":
				wordsAnswered.parse(reply);
				return { op: "open-hide" };
			case "open-words":
				return { op: "open-words", words: openWordsReply.parse(reply).words };
		}
	} catch {
		return null;
	}
}
