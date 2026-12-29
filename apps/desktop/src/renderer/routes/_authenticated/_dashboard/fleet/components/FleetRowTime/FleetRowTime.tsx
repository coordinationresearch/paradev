import { cn } from "@superset/ui/utils";
import type { TagTone } from "../../utils/rowName";

/** The iPhone's green, amber and red (`Palette`), and darker ones on a light ground. */
export const TONE_CLASS: Record<TagTone, string> = {
	onTime: "text-[#1a7f37] dark:text-[#45da5a]",
	soon: "text-[#9a5b00] dark:text-[#ff9f0a]",
	late: "text-[#cf222e] dark:text-[#ff453a]",
	waited: "text-muted-foreground",
};

/**
 * The number after a session's name: the same words and colors as the iPhone's
 * list, and no emoji. The name itself keeps the hook's
 * emoji, which everything that reads the tag goes by.
 */
export function FleetRowTime({
	head,
	tone,
	className,
}: {
	head: string;
	tone: TagTone;
	className?: string;
}) {
	if (!head) return null;
	return (
		<span
			data-fleet-tag=""
			data-fleet-tone={tone}
			className={cn(
				"shrink-0 whitespace-nowrap tabular-nums",
				TONE_CLASS[tone],
				className,
			)}
		>
			{head}
		</span>
	);
}
