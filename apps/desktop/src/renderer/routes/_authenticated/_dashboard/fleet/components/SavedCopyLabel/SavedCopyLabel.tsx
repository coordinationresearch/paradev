import { useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { useNow } from "@superset/ui/hooks/use-now";
import { cn } from "@superset/ui/utils";

const REDRAW_MS = 30_000;
const MINUTE_MS = 60_000;

export type SavedCopyState = "waiting" | "catching-up" | "ended";

/** Says that a terminal shows an old copy, how old, and why. */
export function SavedCopyLabel({
	savedAt,
	state,
	hostName,
	typed = null,
	typedCut = false,
	now: fixedNow,
}: {
	savedAt: number;
	state: SavedCopyState;
	hostName: string | null;
	/** The keys that wait for the live session. */
	typed?: string | null;
	/** Keys past the limit were not kept. */
	typedCut?: boolean;
	/** Defaults to the clock. */
	now?: Date;
}) {
	const { t } = useLingui();
	const { formatRelativeTime } = useFormat();
	const now = useNow(REDRAW_MS, fixedNow).getTime();

	const age = formatRelativeTime(savedAt, now, {
		numeric: "always",
		style: "short",
	});
	const copy =
		now - savedAt < MINUTE_MS
			? t({ message: "Copy from under a minute ago" })
			: t({ message: `Copy from ${age}` });
	const waitingKeys = !typed
		? null
		: typedCut
			? t({ message: `“${typed}” waits, the rest was not kept` })
			: t({ message: `“${typed}” waits` });
	const why = {
		waiting: hostName
			? t({ message: `waiting for ${hostName}` })
			: t({ message: "waiting for its Mac" }),
		"catching-up": t({ message: "catching up" }),
		ended: t({ message: "this terminal ended" }),
	}[state];

	return (
		<output
			data-saved-copy={state}
			className={cn(
				"flex max-w-full flex-col items-end rounded-md border border-border bg-background px-2 py-0.5 text-muted-foreground text-xs",
				// A copy replaced within a blink needs no label.
				!waitingKeys &&
					"fade-in animate-in fill-mode-backwards delay-200 duration-150",
			)}
		>
			<span className="max-w-full truncate">
				{copy} · {why}
			</span>
			{state !== "ended" && waitingKeys && (
				<span className="max-w-full truncate text-foreground">
					{waitingKeys}
				</span>
			)}
		</output>
	);
}
