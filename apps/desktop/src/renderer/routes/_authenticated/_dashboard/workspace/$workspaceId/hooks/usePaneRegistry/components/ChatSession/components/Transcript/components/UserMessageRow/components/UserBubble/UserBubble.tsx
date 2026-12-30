import { MessageContent } from "@superset/ui/ai-elements/message";
import { cn } from "@superset/ui/utils";
import type { CSSProperties, ReactNode } from "react";
import { BUBBLE_CLIP, bubbleClip, TAIL_HANG } from "./bubbleShape";

const RING_WIDTH = 2;
const RING_VARIABLES = {
	"--bubble-ring-clip": bubbleClip(RING_WIDTH),
	"--bubble-ring-width": `${RING_WIDTH}px`,
	"--tail-hang": `${TAIL_HANG}px`,
} as CSSProperties;

export function UserBubble({
	isFromAgent = false,
	children,
}: {
	/** A parent agent's words to its subagent, which stay gray. */
	isFromAgent?: boolean;
	children: ReactNode;
}) {
	return (
		<MessageContent
			data-fleet-bubble={isFromAgent ? undefined : ""}
			className="relative isolate max-w-[min(100%,36rem)] font-sans group-[.is-user]:rounded-none group-[.is-user]:bg-transparent group-[.is-user]:px-3.5 group-[.is-user]:py-2"
			style={RING_VARIABLES}
		>
			<span
				aria-hidden="true"
				className={cn(
					"absolute inset-x-0 top-0 -z-10",
					isFromAgent ? "bg-foreground/10" : "bg-(--fleet-said)",
				)}
				data-bubble-fill=""
				style={{ bottom: -TAIL_HANG, clipPath: BUBBLE_CLIP }}
			/>
			{children}
		</MessageContent>
	);
}
