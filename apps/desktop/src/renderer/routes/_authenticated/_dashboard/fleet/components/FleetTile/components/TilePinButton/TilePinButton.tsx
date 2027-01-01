import { cn } from "@superset/ui/utils";
import { LuPin } from "react-icons/lu";

/** Keeps a session on the grid after the user answers it. */
export function TilePinButton({
	isPinned,
	canPin,
	onToggle,
	className,
}: {
	isPinned: boolean;
	/** False once three are pinned. */
	canPin: boolean;
	onToggle: () => void;
	className?: string;
}) {
	const label = isPinned
		? "Unpin from the grid"
		: canPin
			? "Keep on the grid"
			: "Three are pinned. The fourth place shows who needs you next";
	return (
		<button
			type="button"
			aria-label={label}
			aria-pressed={isPinned}
			aria-disabled={!isPinned && !canPin}
			title={label}
			onClick={() => {
				if (isPinned || canPin) onToggle();
			}}
			className={cn(
				"no-drag flex size-6 shrink-0 items-center justify-center rounded-full outline-none hover:bg-accent/50 focus-visible:ring-1 focus-visible:ring-ring",
				isPinned ? "text-foreground" : "text-muted-foreground",
				!isPinned && !canPin && "opacity-40",
				className,
			)}
		>
			<LuPin className="size-3.5" fill={isPinned ? "currentColor" : "none"} />
		</button>
	);
}
