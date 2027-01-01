import type { ReactNode } from "react";
import { MarkdownView } from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/MarkdownView";
import { STAGE_ICON, type Stage } from "../../../../../../utils/queue";
import { STAGE_TITLE } from "../../../../../../utils/sessionCard";
import { ChatCard } from "../ChatCard";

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
		<ChatCard
			aria-label={STAGE_TITLE[stage]}
			className="mt-3"
			data-stage-card={stage}
			heading={
				<>
					<span>{STAGE_ICON[stage]}</span>
					{STAGE_TITLE[stage]}
				</>
			}
			time={
				<span data-find-skip="" title={exactTime}>
					{time}
				</span>
			}
		>
			{purpose && (
				<div data-session-purpose="">
					<MarkdownView
						className="text-muted-foreground leading-5"
						final
						text={purpose}
					/>
				</div>
			)}
			<MarkdownView className="text-foreground leading-5" final text={words} />
			{children}
		</ChatCard>
	);
}
