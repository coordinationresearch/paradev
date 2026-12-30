import { cn } from "@superset/ui/utils";
import type { MouseEvent } from "react";
import {
	BUBBLE_CLIP,
	TAIL_HANG,
} from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/UserMessageRow/components/UserBubble";
import { keepsFocus } from "../../../../../../utils/swallowHeld";
import { FleetKeys } from "../../../../../FleetKeys";

/** An answer as the app draws a message the user hasn't sent (`--assistant-soft`), in the shape of the bubble it becomes. A click anywhere on it sends it. */
export function Draft({
	n,
	text,
	keys,
	shortcut,
	note,
	isDim,
	isSending,
	onPress,
}: {
	/** `TAKE`, or the suggested answer's place. */
	n: number;
	text: string;
	/** What the user presses to send it. */
	keys: string | null;
	/** The same, for a screen reader. */
	shortcut: string | undefined;
	note: string | null;
	/** Its key doesn't reach it now, since the keyboard is elsewhere. */
	isDim: boolean;
	isSending: boolean;
	onPress: (event: MouseEvent) => void;
}) {
	return (
		<div className="flex w-full items-center justify-end gap-2">
			{isSending ? (
				<output className="shrink-0 text-muted-foreground text-xs">
					Sending
				</output>
			) : (
				<>
					{note && (
						<span className="shrink-0 text-muted-foreground text-xs">
							{note}
						</span>
					)}
					{keys && (
						<FleetKeys keys={keys} className={cn(isDim && "opacity-50")} />
					)}
				</>
			)}
			<button
				type="button"
				tabIndex={-1}
				data-fleet-draft={n}
				aria-keyshortcuts={shortcut}
				disabled={isSending}
				className={cn(
					"group/draft relative isolate min-w-0 max-w-[36rem] whitespace-pre-wrap break-words px-3.5 py-2 text-left font-sans text-foreground text-sm transition-opacity",
					isSending && "opacity-60",
				)}
				{...keepsFocus}
				onClick={onPress}
			>
				<span
					aria-hidden="true"
					className="-z-10 absolute inset-x-0 top-0 bg-(--fleet-draft) transition-colors group-enabled/draft:group-hover/draft:bg-(--fleet-draft-hover)"
					style={{ bottom: -TAIL_HANG, clipPath: BUBBLE_CLIP }}
				/>
				{text}
			</button>
		</div>
	);
}
