import { TileNote } from "../TileNote";

/** A slot with no session, one still starting, or a pinned one this window can't find. */
export function EmptyTile({
	isStarting = false,
	onUnpin,
}: {
	isStarting?: boolean;
	onUnpin?: () => void;
}) {
	return (
		<div className="min-h-0 min-w-0 rounded-md border border-border border-dashed">
			<TileNote>
				{isStarting ? (
					"Starting a new session…"
				) : onUnpin ? (
					<>
						The pinned session isn't on a Mac that answers
						<button
							type="button"
							onClick={onUnpin}
							className="rounded px-2 py-1 text-foreground hover:bg-accent"
						>
							Unpin
						</button>
					</>
				) : (
					"Nothing waiting"
				)}
			</TileNote>
		</div>
	);
}
