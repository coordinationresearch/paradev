import { PAGE_PINCH_ZOOM_LIMITS } from "@superset/shared/page-zoom";
import {
	FLEET_PAGE_CHANNEL,
	type FleetPageMessage,
} from "shared/types/fleet-pages";
import { z } from "zod";

const MAX_SIDE = 100_000;
const MAX_INSET = 1_000;
const { min, max } = PAGE_PINCH_ZOOM_LIMITS;

const channel = z.literal(FLEET_PAGE_CHANNEL);
const side = z.number().min(1).max(MAX_SIDE);
const offset = z
	.number()
	.min(0)
	.max(MAX_SIDE * max);

const frameMessage = z.discriminatedUnion("type", [
	z.object({
		channel,
		type: z.literal("pinch"),
		viewport: z.object({
			scale: z.number().min(min).max(max),
			x: offset,
			y: offset,
			width: side,
			height: side,
		}),
	}),
	z.object({ channel, type: z.literal("ready") }),
	z.object({
		channel,
		type: z.literal("top-inset"),
		px: z.number().min(0).max(MAX_INSET),
	}),
	z.object({ channel, type: z.literal("glass"), isClear: z.boolean() }),
	z.object({ channel, type: z.literal("touched") }),
	z.object({ channel, type: z.literal("heard") }),
	z.object({ channel, type: z.literal("acted") }),
]);

/** Null for anything else: the page's own scripts can send what they like. */
export const readFrameMessage = (data: unknown): FleetPageMessage | null =>
	frameMessage.safeParse(data).data ?? null;
