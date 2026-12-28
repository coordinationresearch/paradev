import { splitIcons } from "../../utils/queue";

/**
 * The mark and stage icon that the stage hook puts before a session's own
 * emoji, in the space left of its name, so that every row's emoji and title
 * start in one column. At 35% they read as apart from the
 * session's own emoji.
 */
export function FleetRowIcons({ name }: { name: string }) {
	const { icons } = splitIcons(name);
	if (icons.length === 0) return null;
	return (
		<span
			data-fleet-icons=""
			className="absolute inset-y-0 left-0 flex w-[30px] items-center justify-end pr-px text-[11px] opacity-35"
		>
			{icons.map((icon) => (
				<span key={icon} className="flex w-[13px] shrink-0 justify-center">
					{icon}
				</span>
			))}
		</span>
	);
}
