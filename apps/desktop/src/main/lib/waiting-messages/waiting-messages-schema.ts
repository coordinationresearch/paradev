import {
	type SendOutcome,
	WAITING_MESSAGE_MAX_CHARS,
	type WaitingMessage,
} from "shared/types/waiting-messages";
import { z } from "zod";

const id = z.string().min(1).max(200);
const why = z.enum([
	"moved-on",
	"unread",
	"asking",
	"closed",
	"in-doubt",
	"refused",
]);
export const readUpToSchema = z
	.union([z.number(), z.literal("live")])
	.nullable();

export const waitingTargetSchema = z.object({
	terminalId: id,
	workspaceId: id,
	hostId: id,
	sessionId: z.string().max(200).nullable(),
});

export const waitingTextSchema = z.string().max(WAITING_MESSAGE_MAX_CHARS);

export const waitingMessageSchema = waitingTargetSchema.extend({
	text: waitingTextSchema,
	status: z.enum(["writing", "waiting", "sending", "held"]),
	read: readUpToSchema,
	rev: z.number(),
	changedAt: z.number(),
	why: why.optional(),
	detail: z.string().optional(),
	isNoticed: z.boolean().optional(),
}) satisfies z.ZodType<WaitingMessage>;

export const sendOutcomeSchema = z.discriminatedUnion("status", [
	z.object({ status: z.literal("sent") }),
	z.object({ status: z.literal("waiting") }),
	z.object({
		status: z.literal("held"),
		why,
		detail: z.string().max(2_000).optional(),
	}),
]) satisfies z.ZodType<SendOutcome>;
