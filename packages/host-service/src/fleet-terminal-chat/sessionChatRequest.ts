import { z } from "zod";
import { MAX_LOOSE } from "./readChatPage";

const place = z.number().int().nonnegative();
const loose = z.array(place).max(MAX_LOOSE);

/** `file` is the one the reader's pages came from: another starts the chat over. */
export const sessionChatRequestSchema = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("latest") }),
	z.object({
		kind: z.literal("newer"),
		file: z.string(),
		start: place,
		turn: place,
		end: place,
		loose,
	}),
	z.object({
		kind: z.literal("older"),
		file: z.string(),
		before: place,
		loose,
	}),
]);
export type SessionChatRequest = z.infer<typeof sessionChatRequestSchema>;
