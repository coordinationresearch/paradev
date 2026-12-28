/**
 * A folder's row count read from its data so it stays while the folder
 * is closed. Nothing for an empty folder.
 */
export function FleetCount({ count }: { count: number }) {
	if (count === 0) return null;
	return (
		<span
			data-fleet-count=""
			className="shrink-0 font-semibold text-[11px] text-muted-foreground tabular-nums"
		>
			{count}
		</span>
	);
}
