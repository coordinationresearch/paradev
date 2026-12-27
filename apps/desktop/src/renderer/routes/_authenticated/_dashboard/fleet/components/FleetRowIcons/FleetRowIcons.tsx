import { splitIcons } from "../../utils/queue";

/**
 * The mark and stage icon that the stage hook puts before a session's own
 * emoji, in the space left of its name, so that every row's emoji and title
 * start under its folder's.
 */
export function FleetRowIcons({ name }: { name: string }) {
	const { icons } = splitIcons(name);
	if (icons.length === 0) return null;
	return (
		<span
			data-fleet-icons=""
			className="absolute inset-y-0 left-0 flex w-8 items-center justify-end pr-px text-[11px]"
		>
			{icons.map((icon) => (
				<span key={icon} className="flex w-3.5 shrink-0 justify-center">
					{icon}
				</span>
			))}
		</span>
	);
}
