import type { ReactNode } from "react";
import { MarkdownView } from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/MarkdownView";
import { STAGE_ICON, type Stage } from "../../../../../../utils/queue";
import { STAGE_TITLE } from "../../../../../../utils/sessionCard";

/** Where a finished reply leaves the session. */
export function StageCard({
	stage,
	time,
	exactTime,
	purpose,
	words,
	children,
}: {
	stage: Stage;
	time: string;
	/** On hover. */
	exactTime?: string;
	/** What the session is for, Markdown. */
	purpose?: string;
	/** Markdown. */
	words: string;
	/** The page it sends the user to. */
	children?: ReactNode;
}) {
	return (
		<section
			aria-label={STAGE_TITLE[stage]}
			className="mt-3 space-y-1.5 rounded-xl border border-border bg-muted/40 px-3 py-2.5"
			data-stage-card={stage}
		>
			<div className="flex items-baseline justify-between gap-3">
				<span className="font-semibold">
					<span className="mr-1.5">{STAGE_ICON[stage]}</span>
					{STAGE_TITLE[stage]}
				</span>
				<span
					className="shrink-0 text-muted-foreground text-xs tabular-nums"
					data-find-skip=""
					title={exactTime}
				>
					{time}
				</span>
			</div>
			{purpose && (
				<div data-session-purpose="">
					<MarkdownView
						className="text-muted-foreground"
						final
						text={purpose}
					/>
				</div>
			)}
			<MarkdownView className="text-foreground" final text={words} />
			{children}
		</section>
	);
}
