import { PaneNotice } from "../PaneNotice";

const BUTTON =
	"rounded-full px-2.5 py-0.5 font-medium hover:bg-foreground/20 disabled:opacity-50 disabled:hover:bg-transparent";

/** Keys the live session didn't get, for the user to send or drop. */
export function UnsentKeysNotice({
	keys,
	reason,
	canSend,
	onSend,
	onDiscard,
}: {
	keys: string;
	reason: "changed" | "in-doubt";
	/** False while the terminal still shows its copy. */
	canSend: boolean;
	onSend: () => void;
	onDiscard: () => void;
}) {
	const isChanged = reason === "changed";
	return (
		<PaneNotice
			data-unsent-keys={reason}
			isAmber
			label={
				isChanged ? "Not sent: the screen changed" : "May not have arrived"
			}
			note={`“${keys}”`}
		>
			<button type="button" onClick={onDiscard} className={BUTTON}>
				Discard
			</button>
			<button
				type="button"
				disabled={!canSend}
				onClick={onSend}
				className={`${BUTTON} bg-foreground/10`}
			>
				{isChanged ? "Send" : "Send again"}
			</button>
		</PaneNotice>
	);
}
