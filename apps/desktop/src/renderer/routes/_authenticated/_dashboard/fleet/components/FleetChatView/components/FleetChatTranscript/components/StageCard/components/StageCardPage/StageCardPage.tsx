import { ChevronRight, FileText } from "lucide-react";

/** The page a card sends the user to. The whole pill opens it. */
export function StageCardPage({
	title,
	picture,
	onOpen,
}: {
	title: string;
	/** A data URL. */
	picture?: string;
	onOpen: () => void;
}) {
	return (
		<button
			className="group/page flex h-9 max-w-full items-center gap-2 rounded-full border border-foreground/15 bg-popover pr-3 pl-2.5 text-left transition-colors hover:border-foreground/30 dark:bg-foreground/10 dark:hover:bg-foreground/15"
			data-find-skip=""
			onClick={onOpen}
			type="button"
		>
			{picture ? (
				<img
					src={picture}
					alt=""
					className="h-6 w-[34px] shrink-0 rounded-[5px] object-cover object-top ring-1 ring-foreground/15"
				/>
			) : (
				<FileText className="size-4 shrink-0 text-muted-foreground" />
			)}
			<span
				className="ph-no-capture min-w-0 truncate font-medium text-[13px]"
				title={title}
			>
				{title}
			</span>
			<ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover/page:text-foreground" />
		</button>
	);
}
