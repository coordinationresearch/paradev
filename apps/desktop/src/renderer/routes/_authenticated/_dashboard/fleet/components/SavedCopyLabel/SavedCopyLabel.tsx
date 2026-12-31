import { useFormat } from "@superset/i18n/react";
import { useNow } from "@superset/ui/hooks/use-now";

const REDRAW_MS = 30_000;

/**
 * What the connection pill can't say for one pane: how old its screen is when
 * several panes show old ones, and the keys that wait in it.
 */
export function SavedCopyLabel({
	savedAt,
	hostName,
	typed,
	typedCut = false,
	now: fixedNow,
}: {
	/** Null when the pill says it. */
	savedAt: number | null;
	hostName: string | null;
	/** The keys that wait for the live session. */
	typed: string | null;
	/** Keys past the limit were not kept. */
	typedCut?: boolean;
	/** Defaults to the clock. */
	now?: Date;
}) {
	const { formatRelativeTime } = useFormat();
	const now = useNow(REDRAW_MS, fixedNow).getTime();
	if (savedAt === null && !typed) return null;
	return (
		<output
			data-saved-copy="note"
			className="flex max-w-full flex-col items-end rounded-md border border-border bg-background px-2 py-0.5 text-muted-foreground text-xs"
		>
			{savedAt !== null && (
				<span className="max-w-full truncate">
					Screen from{" "}
					{formatRelativeTime(savedAt, now, {
						numeric: "always",
						style: "short",
					})}
				</span>
			)}
			{typed && (
				<span className="flex max-w-full flex-wrap justify-end gap-x-1">
					<span className="max-w-full truncate">
						Sends when {hostName ?? "its Mac"} is back:
					</span>
					<span className="max-w-full truncate text-foreground">{typed}</span>
					{typedCut && <span className="shrink-0">(the rest is lost)</span>}
				</span>
			)}
		</output>
	);
}
