import { useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";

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
	const { t } = useLingui();
	return (
		<output
			data-unsent-keys={reason}
			className="pointer-events-auto flex max-w-full items-center gap-1 rounded-md border border-border bg-background py-0.5 pr-0.5 pl-2 text-foreground text-xs"
		>
			<span className="min-w-0 truncate">
				{reason === "changed"
					? t({ message: `Not sent, the screen may have changed: “${keys}”` })
					: t({ message: `May not have arrived: “${keys}”` })}
			</span>
			<Button
				size="xs"
				variant="secondary"
				disabled={!canSend}
				onClick={onSend}
			>
				{t({ message: "Send", context: "keys typed in a terminal" })}
			</Button>
			<Button size="xs" variant="ghost" onClick={onDiscard}>
				{t({ message: "Discard", context: "keys typed in a terminal" })}
			</Button>
		</output>
	);
}
