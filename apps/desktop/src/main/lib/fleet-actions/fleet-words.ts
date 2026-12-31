import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

/** The launcher deletes the file by then. One it left behind is no view. */
const FRESH_MS = 2 * 60_000;
/** A send can take longer, and nothing here can be pressed again. */
const SEND_FRESH_MS = 5 * 60_000;
const SEND_STATES: readonly string[] = ["sending", "sent", "unsure"];
/** Far more than anyone reads before a yes. */
const MAX_BYTES = 256 * 1024;

/** Any one word. The launcher makes it, and a message with a space can't pass for it. */
export const wordsHash = z.string().regex(/^\S{1,256}$/);

const showingFile = z
	.object({
		v: z.literal(1),
		host_id: z.string().min(1),
		ws: z.string().min(1),
		id: z.string().min(1),
		/** In seconds. */
		at: z.number(),
		state: z.enum([
			"loading",
			"ready",
			"sending",
			"sent",
			"changed",
			"refused",
			"unsure",
			"error",
		]),
		person: z.string().nullish(),
		network: z.string().nullish(),
		words: z.array(z.string()).nullish(),
		files: z.array(z.string()).nullish(),
		sha256: z.union([z.literal(""), wordsHash]).nullish(),
		can_send: z.boolean().nullish(),
		note: z.string().nullish(),
		held: z.boolean().nullish(),
	})
	.refine(({ can_send, words, sha256 }) => !can_send || (words && sha256));

export type FleetWordsState = z.infer<typeof showingFile>["state"];

/** The exact words a session wants to send, which the launcher read from the app. */
export interface FleetWords {
	hostId: string;
	workspaceId: string;
	id: string;
	/** When the launcher wrote it, in seconds. */
	at: number;
	state: FleetWordsState;
	person: string;
	network: string;
	/** One string for each message. */
	words: string[];
	/** Names alone. */
	files: string[];
	/** The launcher's name for these exact words. A send gives it back, and never the words. */
	sha256: string;
	canSend: boolean;
	/** The launcher's own sentence about them, in any state. */
	note: string;
	/** A card in the chat asked for them, so only a card draws them. */
	isHeld?: true;
}

/** Null without a file that can be read whole. Nothing says why, since an error could quote the words. */
export function readWords(dir: string, now: number): FleetWords | null {
	try {
		const file = join(dir, "showing.json");
		if (statSync(file).size > MAX_BYTES) return null;
		const showing = showingFile.parse(JSON.parse(readFileSync(file, "utf8")));
		const isSend = SEND_STATES.includes(showing.state) && !showing.can_send;
		const life = isSend ? SEND_FRESH_MS : FRESH_MS;
		if (Math.abs(now - showing.at * 1000) > life) return null;
		return {
			hostId: showing.host_id,
			workspaceId: showing.ws,
			id: showing.id,
			at: showing.at,
			state: showing.state,
			person: showing.person ?? "",
			network: showing.network ?? "",
			words: showing.words ?? [],
			files: showing.files ?? [],
			sha256: showing.sha256 ?? "",
			canSend: showing.can_send === true,
			note: showing.note ?? "",
			...(showing.held && { isHeld: true as const }),
		};
	} catch {
		return null;
	}
}
