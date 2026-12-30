import { ChevronRight } from "lucide-react";

/** The page a card sends the user to. The whole row opens it. */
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
			className="group/page -mx-1.5 flex w-[calc(100%+0.75rem)] items-center gap-2.5 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-foreground/5"
			data-find-skip=""
			onClick={onOpen}
			type="button"
		>
			{picture && (
				<img
					src={picture}
					alt=""
					className="h-[42px] w-[58px] shrink-0 rounded object-cover object-top"
				/>
			)}
			<span className="ph-no-capture line-clamp-2 min-w-0 flex-1 break-words text-[13px] leading-[17px]">
				{title}
			</span>
			<ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover/page:text-foreground" />
		</button>
	);
}
