import { cn } from "@superset/ui/utils";
import { LuPin } from "react-icons/lu";

/** Keeps the tile's session and view where they are. */
export function TilePinButton({
	isPinned,
	canPin,
	onToggle,
}: {
	isPinned: boolean;
	/** False once three tiles are pinned. */
	canPin: boolean;
	onToggle: () => void;
}) {
	const label = isPinned
		? "Unpin from this tile"
		: canPin
			? "Pin to this tile"
			: "Three tiles are pinned. The fourth shows who needs you next";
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
				"flex size-5 shrink-0 items-center justify-center rounded outline-none hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring",
				isPinned ? "text-foreground" : "text-muted-foreground",
				!isPinned && !canPin && "opacity-40",
			)}
		>
			<LuPin className="size-3.5" fill={isPinned ? "currentColor" : "none"} />
		</button>
	);
}
