import { Kbd } from "@superset/ui/kbd";
import { cn } from "@superset/ui/utils";
import type { GridAnswer } from "../../../../hooks/useGridAnswer";
import type { SessionCard } from "../../../../utils/sessionCard";
import { keepsFocus } from "../../../../utils/swallowHeld";
import { PILL } from "../../../FleetSuggestionStrip";

/** The last character keeps ↩ from drawing as an emoji. */
const ANSWER_KEYS = "⌥↩\uFE0E";

/** What the answer would say yes to: the chat may have moved on from its question. */
function yesTo({ asks, text }: SessionCard): string {
	if (asks.length === 0) return text;
	if (asks.length === 1) return asks[0].rec || asks[0].body || asks[0].title;
	return asks.map(({ title, body }) => title || body).join(", ");
}

/** The recommended answer, over the chat's bottom right corner as on every other terminal. It takes no room, so the chat never redraws. */
export function TileAsk({
	card,
	answer,
}: {
	card: SessionCard;
	answer: GridAnswer;
}) {
	const line = yesTo(card);
	const canAnswer = answer.label !== null && !answer.isTyping;
	return (
		<div data-fleet-ask="" className="relative z-10 h-0 shrink-0">
			<div className="@container/strip pointer-events-none absolute inset-x-2 bottom-2 flex justify-end">
				{(answer.sending || canAnswer) && (
					<div
						className={cn(
							PILL,
							"@min-[30rem]/strip:max-w-[60%] flex h-7 max-w-[75%] overflow-hidden text-sm",
						)}
					>
						{answer.sending ? (
							<p className="flex min-w-0 items-center px-2 text-muted-foreground">
								<span className="truncate">{answer.sending}</span>
							</p>
						) : (
							<button
								type="button"
								aria-keyshortcuts="Alt+Enter"
								title={line}
								{...keepsFocus}
								onClick={() => answer.answer()}
								className="-outline-offset-2 flex min-w-0 items-center gap-2 px-2 text-left hover:bg-muted"
							>
								<Kbd className="min-w-9 shrink-0 border border-muted-foreground/40 bg-transparent">
									{ANSWER_KEYS}
								</Kbd>
								<span className="shrink-0">{answer.label}</span>
								<span className="min-w-0 truncate text-muted-foreground text-xs">
									{line}
								</span>
							</button>
						)}
					</div>
				)}
			</div>
		</div>
	);
}
