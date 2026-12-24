/**
 * A pinned copy of a section's header, laid out as `DashboardSidebarSectionHeader`
 * is so that nothing shifts as one takes over from the other. It counts the
 * section's rows, since they may be out of view.
 */
export function FleetPinnedSection({
	id,
	label,
	count,
	onJump,
}: {
	id: string;
	label: string;
	count: number;
	onJump: () => void;
}) {
	return (
		<button
			type="button"
			tabIndex={-1}
			data-fleet-pinned-section={id}
			// The click only scrolls, so the terminal keeps the keyboard.
			onMouseDown={(event) => event.preventDefault()}
			onClick={onJump}
			className="flex h-7 w-full shrink-0 items-center gap-1.5 pr-2 pl-4 text-left text-[10px] font-semibold uppercase tracking-[0.075em] text-muted-foreground transition-colors hover:text-foreground"
		>
			<span className="truncate">{label}</span>
			{count > 0 && <span className="tabular-nums opacity-70">{count}</span>}
		</button>
	);
}
