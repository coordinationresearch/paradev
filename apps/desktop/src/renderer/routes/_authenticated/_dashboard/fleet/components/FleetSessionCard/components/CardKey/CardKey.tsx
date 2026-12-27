import { Kbd } from "@superset/ui/kbd";
import { cn } from "@superset/ui/utils";

/**
 * The key that presses a control on the card. It dims
 * while the keyboard is the terminal's.
 */
export function CardKey({
	keys,
	className,
}: {
	keys: string;
	className?: string;
}) {
	return (
		<Kbd
			aria-hidden="true"
			className={cn(
				"h-4 min-w-4 bg-current/15 px-1 text-[10px] text-inherit opacity-40 transition-opacity duration-150 group-data-[keys=on]/card:opacity-100 motion-reduce:transition-none",
				className,
			)}
		>
			{keys}
		</Kbd>
	);
}
