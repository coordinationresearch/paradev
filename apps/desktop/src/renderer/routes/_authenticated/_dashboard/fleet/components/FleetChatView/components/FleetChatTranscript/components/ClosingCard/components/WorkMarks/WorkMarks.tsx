import { useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { CircleCheck, CircleDashed, CircleHelp, Clock } from "lucide-react";
import { useTurnFiles } from "../../../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/providers/TurnFilesProvider";
import { useTurnWhere } from "./hooks/useTurnWhere";

const LOOKS = {
	done: { Icon: CircleCheck, ink: "text-emerald-600 dark:text-emerald-500" },
	not: { Icon: CircleDashed, ink: "text-amber-700 dark:text-amber-400" },
	waiting: { Icon: Clock, ink: "text-muted-foreground" },
	unknown: { Icon: CircleHelp, ink: "text-muted-foreground" },
};

/** Where the newest turn's files are now, from git and the installed apps. */
export function WorkMarks({
	turnId,
	startedAt,
}: {
	turnId: string;
	/** When the turn began. */
	startedAt: number;
}) {
	const { t } = useLingui();
	const files = useTurnFiles();
	const paths = files?.cardTurnId === turnId ? files.pathsOf(turnId) : [];
	const { landed, mac, phone } = useTurnWhere(paths, startedAt);
	const marks: { look: keyof typeof LOOKS; text: string }[] = [];
	if (landed?.state === "yes") marks.push({ look: "done", text: t`Landed` });
	if (landed?.state === "no") marks.push({ look: "not", text: t`Not landed` });
	if (landed?.state === "unknown")
		marks.push({ look: "unknown", text: t`Landing unknown` });
	// Work that landed and isn't in the Mac's app yet has no mark for it: "Landed" alone says so.
	if (mac?.state === "yes") marks.push({ look: "done", text: t`On your Mac` });
	if (mac?.state === "unknown")
		marks.push({ look: "unknown", text: t`Your Mac: unknown` });
	if (phone?.state === "yes")
		marks.push({ look: "done", text: t`On your iPhone` });
	if (phone?.state === "no")
		marks.push({ look: "waiting", text: t`iPhone: waiting` });
	if (phone?.state === "unknown")
		marks.push({ look: "unknown", text: t`iPhone: unknown` });
	return marks.map(({ look, text }) => {
		const { Icon, ink } = LOOKS[look];
		return (
			<span className="flex items-center gap-1" data-find-skip="" key={text}>
				<Icon aria-hidden className={cn("size-3.5", ink)} />
				{text}
			</span>
		);
	});
}
