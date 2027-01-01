import { cn } from "@superset/ui/utils";
import {
	BUBBLE_CLIP,
	TAIL_HANG,
} from "../../../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/UserMessageRow/components/UserBubble";
import {
	CHAT_COLUMN_CLASSNAME,
	CHAT_GUTTER_CLASSNAME,
} from "../../../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/constants";

const ONE_LINE_PX = 36;

/** What the user said, then the lines of the answer, as shares of the column. */
const TURNS = [
	{ said: "42%", answer: ["96%", "88%", "54%"] },
	{ said: "58%", answer: ["92%", "97%", "81%", "36%"] },
	{ said: "34%", answer: ["94%", "62%"] },
	{ said: "50%", answer: ["90%", "95%", "47%"] },
];

/** The shape of a chat read from its end. It holds still, as the app's do. */
export function FleetChatBones() {
	return (
		<div
			aria-hidden="true"
			className={cn(
				CHAT_GUTTER_CLASSNAME,
				"flex h-full flex-col justify-end overflow-hidden [mask-image:var(--chat-top-mask,none)] [mask-composite:intersect] pb-[calc(var(--chat-box,0px)+2rem)]",
			)}
		>
			<div
				className={cn(
					CHAT_COLUMN_CLASSNAME,
					"flex shrink-0 flex-col gap-7 px-4",
				)}
			>
				{TURNS.map(({ said, answer }) => (
					<div key={said} className="flex flex-col gap-6">
						<span
							className="ml-auto bg-foreground/[0.06]"
							style={{
								width: said,
								height: ONE_LINE_PX + TAIL_HANG,
								clipPath: BUBBLE_CLIP,
							}}
						/>
						<div className="flex flex-col gap-3">
							{answer.map((width) => (
								<span
									key={width}
									className="h-2 rounded-full bg-foreground/[0.06]"
									style={{ width }}
								/>
							))}
						</div>
					</div>
				))}
			</div>
		</div>
	);
}
