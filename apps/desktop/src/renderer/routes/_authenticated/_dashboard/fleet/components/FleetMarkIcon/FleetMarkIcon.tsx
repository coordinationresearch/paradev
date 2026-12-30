import { cn } from "@superset/ui/utils";
import type { Priority } from "../../utils/queue";

const LOOK = {
	urgent: {
		label: "Urgent",
		color: "text-[#cf222e] dark:text-[#ff453a]",
		// A disc with the "!" cut out of it.
		path: "M8 .5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM8 3.4a1.05 1.05 0 0 0-1.05 1.05V8.4a1.05 1.05 0 0 0 2.1 0V4.45A1.05 1.05 0 0 0 8 3.4ZM8 10.4a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3Z",
		stroke: 0,
	},
	high: {
		label: "Important",
		color: "text-[#cc8c00] dark:text-[#ffd60a]",
		path: "m8 1.5 1.95 4.15 4.5.6-3.3 3.15.83 4.5L8 11.7l-3.98 2.2.83-4.5-3.3-3.15 4.5-.6Z",
		stroke: 1.2,
	},
} as const;

/**
 * The mark of an urgent (🚨 in the name) or important (⭐) session: a red "!"
 * badge or a yellow star, the pair the launcher, Fleet and the iPhone app draw
 * too. The name keeps the
 * emoji, since typing one there is how a mark is set.
 */
export function FleetMarkIcon({
	priority,
	className,
}: {
	priority: Priority;
	className?: string;
}) {
	const { label, color, path, stroke } = LOOK[priority];
	return (
		<svg
			viewBox="0 0 16 16"
			role="img"
			aria-label={label}
			data-fleet-mark-icon={priority}
			fill="currentColor"
			fillRule="evenodd"
			stroke={stroke ? "currentColor" : "none"}
			strokeWidth={stroke}
			strokeLinejoin="round"
			className={cn("size-[11px] shrink-0", color, className)}
		>
			<path d={path} />
		</svg>
	);
}
