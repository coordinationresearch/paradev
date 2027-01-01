import type { ToolCall } from "@superset/chat/protocol";
import { z } from "zod";

const stepPictureSchema = z.object({
	type: z.literal("step_picture"),
	at: z.number(),
	index: z.number(),
	name: z.string(),
	mimeType: z.string(),
	width: z.number().positive().optional(),
	height: z.number().positive().optional(),
});

/** Fleet: a picture a step gave its agent, and where the session's file has it. */
export type StepPicture = z.infer<typeof stepPictureSchema>;

export const stepPictureKey = ({ at, index }: StepPicture) =>
	`step:${at}:${index}`;

export function stepPictures({
	attachments = [],
}: Pick<ToolCall, "attachments">): StepPicture[] {
	return attachments.flatMap((attachment) => {
		const { data } = stepPictureSchema.safeParse(attachment);
		return data ? [data] : [];
	});
}
