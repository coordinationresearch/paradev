import { TileNote } from "../TileNote";

/** A place with no session, one still starting, or a pinned one this window can't find. */
export function EmptyTile({
	note,
	onUnpin,
}: {
	note: string;
	onUnpin?: () => void;
}) {
	return (
		<TileNote>
			{note}
			{onUnpin && (
				<button
					type="button"
					onClick={onUnpin}
					className="rounded-md px-2 py-1 text-foreground hover:bg-accent/50"
				>
					Unpin
				</button>
			)}
		</TileNote>
	);
}
