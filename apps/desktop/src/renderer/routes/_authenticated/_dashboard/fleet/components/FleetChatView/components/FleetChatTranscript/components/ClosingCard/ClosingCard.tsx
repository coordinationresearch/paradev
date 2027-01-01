import { useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { useNow } from "renderer/hooks/useNow";
import { CopyButton } from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/CopyButton";
import { TurnFilesButton } from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/TurnFilesButton";
import { WorkingFor } from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/TurnGroupSection/components/WorkingFor";
import type { ClosingLine } from "../../../../../../utils/closingLine";
import type { Stage } from "../../../../../../utils/queue";
import { stageTime } from "../../../../../../utils/stageTime";
import { StageCard } from "../StageCard";
import { ClosingPage } from "./components/ClosingPage";
import { WorkMarks } from "./components/WorkMarks";

const REDRAW_MS = 15_000;
/** A reply older than this says how old it is, whatever time it named. */
const COUNTS_FOR_MS = 24 * 60 * 60_000;
const SENDS_TO_A_PAGE: ReadonlySet<Stage> = new Set([
	"review",
	"peek",
	"grill",
	"quick",
]);

/** A finished reply's last line, the page it sends the user to, and where its work is now. */
export function ClosingCard({
	closing,
	purpose,
	at,
	isLatest,
	startedAt,
	completedAt,
	response,
	turnId,
}: {
	closing: ClosingLine;
	/** What the session is for, when the reply opened with it. */
	purpose: string;
	at: number;
	/** No turn came after it, so its times still count. */
	isLatest: boolean;
	/** When its turn began. */
	startedAt: number;
	completedAt: number | undefined;
	/** What Copy takes, Markdown. */
	response: string;
	turnId: string;
}) {
	const { t } = useLingui();
	const { formatDateTime, formatRelativeOrDate } = useFormat();
	const now = useNow(REDRAW_MS);
	const { stage, until, words } = closing;
	const counts = isLatest && now.getTime() - at < COUNTS_FOR_MS;
	const counted = counts ? stageTime(until, at, now.getTime()) : null;
	const age = formatRelativeOrDate(at, now);
	return (
		<StageCard
			stage={stage}
			time={counted?.text ?? ((counts && until) || age)}
			exactTime={counted?.exact ?? formatDateTime(at)}
			purpose={purpose}
			words={words}
		>
			{SENDS_TO_A_PAGE.has(stage) && (
				<ClosingPage line={words} startedAt={startedAt} repliedAt={at} />
			)}
			<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-xs">
				{completedAt !== undefined && (
					<WorkingFor
						className="py-0 text-muted-foreground text-xs"
						completedAtMs={completedAt}
						startedAtMs={startedAt}
					/>
				)}
				<TurnFilesButton turnId={turnId} />
				<WorkMarks turnId={turnId} startedAt={startedAt} />
				<CopyButton
					text={response}
					tooltip
					className="chat-footer-copy -my-1 -mr-1 ml-auto"
					label={t({ message: "Copy response" })}
				/>
			</div>
		</StageCard>
	);
}
