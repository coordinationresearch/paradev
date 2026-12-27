import { LuArrowLeftRight } from "react-icons/lu";

/** Opens the palette on this tile. */
export function TileSwapButton({
	shortcut,
	onSwap,
}: {
	shortcut: string;
	onSwap: () => void;
}) {
	return (
		<button
			type="button"
			aria-label="Swap this session"
			title={`Swap this session (${shortcut})`}
			onClick={onSwap}
			className="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground outline-none hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring"
		>
			<LuArrowLeftRight className="size-3.5" />
		</button>
	);
}
