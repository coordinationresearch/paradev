import { plural } from "@lingui/core/macro";
import { cn } from "@superset/ui/utils";
import { ChevronRight } from "lucide-react";
import { useTurnFiles } from "../../providers/TurnFilesProvider";

/** Fleet: "33 files", which shows and hides them. */
export function TurnFilesButton({
	turnId,
	isInCard = false,
	className,
}: {
	turnId: string;
	isInCard?: boolean;
	className?: string;
}) {
	const files = useTurnFiles();
	const count = files?.pathsOf(turnId).length ?? 0;
	if (!files || count === 0) return null;
	if ((files.cardTurnId === turnId) !== isInCard) return null;
	const isOpen = files.isOpen(turnId);
	return (
		<button
			aria-expanded={isOpen}
			className={cn(
				"flex items-center gap-1 rounded text-muted-foreground text-xs tabular-nums transition-colors hover:text-foreground",
				className,
			)}
			data-find-skip=""
			onClick={() => files.toggle(turnId)}
			type="button"
		>
			{plural(count, { one: "# file", other: "# files" })}
			<ChevronRight
				className={cn("size-3 transition-transform", isOpen && "rotate-90")}
			/>
		</button>
	);
}
