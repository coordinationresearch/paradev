/** "Show N more" or "Show less", the last line of Recent and Queue, and "Show N running" in Priority. */
export function FleetShowMoreButton({
	label,
	onClick,
}: {
	label: string;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			data-fleet-glide=""
			className="flex h-[min(var(--fleet-row),33px)] w-full items-center pl-[38px] text-left text-xs text-muted-foreground hover:text-foreground"
			onClick={onClick}
		>
			{label}
		</button>
	);
}
