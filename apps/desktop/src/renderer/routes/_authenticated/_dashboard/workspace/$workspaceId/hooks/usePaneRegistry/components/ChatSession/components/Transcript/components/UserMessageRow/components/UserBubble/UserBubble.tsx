import { MessageContent } from "@superset/ui/ai-elements/message";
import { cn } from "@superset/ui/utils";
import type { CSSProperties, ReactNode } from "react";
import {
	BUBBLE_CLIP,
	bubbleClip,
	TAIL_HANG,
	taillessClip,
} from "./bubbleShape";

const RING_WIDTH = 2;
const ringVariables = (clip: string, hang: number) =>
	({
		"--bubble-ring-clip": clip,
		"--bubble-ring-width": `${RING_WIDTH}px`,
		"--tail-hang": `${hang}px`,
	}) as CSSProperties;
const WITH_TAIL = {
	ring: ringVariables(bubbleClip(RING_WIDTH), TAIL_HANG),
	fill: { bottom: -TAIL_HANG, clipPath: BUBBLE_CLIP },
};
const TAILLESS = {
	ring: ringVariables(taillessClip(RING_WIDTH), 0),
	fill: { bottom: 0, clipPath: taillessClip() },
};

export function UserBubble({
	isFromAgent = false,
	isWaiting = false,
	hasTail = true,
	children,
}: {
	/** A parent agent's words to its subagent, which stay gray. */
	isFromAgent?: boolean;
	/** It hasn't gone out yet, so its fill is dimmed. */
	isWaiting?: boolean;
	/** Only the last message of a run points at who wrote it. */
	hasTail?: boolean;
	children: ReactNode;
}) {
	const shape = hasTail ? WITH_TAIL : TAILLESS;
	return (
		<MessageContent
			data-fleet-bubble={isFromAgent ? undefined : ""}
			className="relative isolate max-w-[min(100%,36rem)] font-sans group-[.is-user]:rounded-none group-[.is-user]:bg-transparent group-[.is-user]:px-3.5 group-[.is-user]:py-2"
			style={shape.ring}
		>
			<span
				aria-hidden="true"
				className={cn(
					"absolute inset-x-0 top-0 -z-10 transition-opacity duration-300",
					isWaiting && "opacity-90 dark:opacity-55",
					isFromAgent ? "bg-foreground/10" : "bg-(--fleet-said)",
				)}
				data-bubble-fill=""
				style={shape.fill}
			/>
			{children}
		</MessageContent>
	);
}
