import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { Button } from "@superset/ui/button";
import {
	PageUpdateBanner,
	PageVersionBanner,
} from "@superset/ui/page-comments";
import { Spinner } from "@superset/ui/spinner";
import { type ReactNode, useRef } from "react";

export interface FleetPageViewProps {
	phase: "loading" | "ready" | "missing" | "failed" | "off";
	isBusy: boolean;
	/** The older version the pane is held at. */
	oldRevision: number | null;
	isQueued: boolean;
	canShowNewest: boolean;
	offered: number | null;
	/** How far to trust this Mac's copy: a time in ms is when it was confirmed. */
	copy: "fresh" | "never" | "unchecked" | number;
	now: number;
	onShowNewest: () => void;
	onRetry: () => void;
	onCheck: () => void;
	/** The page's frame. */
	children?: ReactNode;
}

const bar =
	"flex h-9 shrink-0 items-center justify-center gap-3 border-b bg-muted/40 px-3 text-xs";

export function FleetPageView({
	phase,
	isBusy,
	oldRevision,
	isQueued,
	canShowNewest,
	offered,
	copy,
	now,
	onShowNewest,
	onRetry,
	onCheck,
	children,
}: FleetPageViewProps) {
	const { formatRelativeTime } = useFormat();
	const root = useRef<HTMLDivElement>(null);
	// The button goes away with its message, and focus would fall to the window.
	const keepFocus = (action: () => void) => () => {
		root.current?.focus();
		action();
	};
	const ago = typeof copy === "number" ? formatRelativeTime(copy, now) : "";

	return (
		<div
			ref={root}
			tabIndex={-1}
			className="flex size-full min-h-0 flex-col outline-none"
		>
			{phase === "ready" && (
				<>
					{oldRevision !== null && (
						<PageVersionBanner
							version={oldRevision}
							onExit={keepFocus(onShowNewest)}
						/>
					)}
					{isQueued && (
						<div className={bar}>
							<span className="truncate text-muted-foreground">
								<Trans>Queued on this Mac, with no version number yet</Trans>
							</span>
							{canShowNewest && offered === null && (
								<Button
									size="xs"
									variant="ghost"
									onClick={keepFocus(onShowNewest)}
								>
									<Trans>Back to current</Trans>
								</Button>
							)}
						</div>
					)}
					<PageUpdateBanner
						version={offered}
						onView={keepFocus(onShowNewest)}
					/>
					{copy !== "fresh" && (
						<output className={bar}>
							<span className="truncate text-muted-foreground">
								{copy === "unchecked" ? (
									<Trans>Couldn't check for a newer version</Trans>
								) : copy === "never" ? (
									<Trans>This may not be the newest version</Trans>
								) : (
									<Trans>Last checked {ago}</Trans>
								)}
							</span>
							<Button
								size="xs"
								variant="ghost"
								disabled={isBusy}
								onClick={keepFocus(onCheck)}
							>
								<Trans>Try again</Trans>
							</Button>
						</output>
					)}
					<div className="min-h-0 flex-1 overflow-hidden">{children}</div>
				</>
			)}
			{phase === "loading" && (
				<div className="flex flex-1 items-center justify-center">
					<Spinner className="size-4" />
				</div>
			)}
			{phase !== "ready" && phase !== "loading" && (
				<output className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground text-sm">
					{phase === "off" ? (
						<Trans>Private pages are off on this Mac</Trans>
					) : phase === "missing" ? (
						<Trans>This page isn't on this Mac yet</Trans>
					) : (
						<Trans>This page could not be opened</Trans>
					)}
					<Button
						size="xs"
						variant="outline"
						disabled={isBusy}
						onClick={keepFocus(onRetry)}
					>
						<Trans>Try again</Trans>
					</Button>
				</output>
			)}
		</div>
	);
}
