import { z } from "zod";

export const savedCopyId = z.string().min(1).max(200);

export const savedCopyAgentSchema = z
	.object({
		sessionId: z.string().max(200).nullable(),
		lastEventAt: z.number(),
		isOver: z.boolean(),
		openedAt: z.number(),
		seenAt: z.number(),
	})
	.nullable()
	.optional();

export const savedCopySchema = z.object({
	terminalId: savedCopyId,
	hostId: z.string().max(200),
	workspaceId: z.string().max(200),
	currentAt: z.number(),
	cols: z.number().int().positive(),
	rows: z.number().int().positive(),
	anchor: z
		.object({
			epoch: z.string().max(200),
			seq: z.number().int().nonnegative(),
		})
		.nullable(),
	proven: z.boolean(),
	agent: savedCopyAgentSchema,
	buffer: z.string(),
});
