import { basename } from "node:path";
import type { ToolCall } from "@superset/chat/protocol";
import { z } from "zod";
import { pictureSize } from "./pictureSize/pictureSize";

const TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

/** A longer line, its newline included, is never read again for a picture. */
export const MAX_PICTURE_LINE_BYTES = 16 * 1024 * 1024;

export interface StepPictureBytes {
	mimeType: string;
	/** Base64. */
	data: string;
}

export const stepPicturePlaceSchema = z.object({
	/** The session's file the chat was read from. */
	file: z.string(),
	/** Where the line that has the picture begins. */
	at: z.number().int().nonnegative(),
	/** Which of that line's pictures it is. */
	index: z.number().int().nonnegative(),
});
export type StepPicturePlace = z.infer<typeof stepPicturePlaceSchema>;

export function pictureBytes(
	mimeType: unknown,
	data: unknown,
): StepPictureBytes | null {
	return typeof mimeType === "string" &&
		TYPES.has(mimeType) &&
		typeof data === "string" &&
		data
		? { mimeType, data }
		: null;
}

export function isPictureLineReadable(line: string): boolean {
	return Buffer.byteLength(line) < MAX_PICTURE_LINE_BYTES;
}

function nameOf({ locations, toolName }: ToolCall, mimeType: string): string {
	const path = locations?.[0]?.path;
	if (path) return basename(path);
	const tool = toolName?.split("__").at(-1) || "image";
	return `${tool}.${mimeType.split("/")[1]}`;
}

/** Says where each picture the step gave its agent is, since the bytes would make a page megabytes. */
export function withStepPictures(
	call: ToolCall,
	at: number,
	pictures: readonly (StepPictureBytes & { index: number })[],
): ToolCall {
	if (pictures.length === 0) return call;
	return {
		...call,
		attachments: [
			...(call.attachments ?? []),
			...pictures.map(({ mimeType, data, index }) => ({
				type: "step_picture",
				at,
				index,
				name: nameOf(call, mimeType),
				mimeType,
				...pictureSize(data),
			})),
		],
	};
}
