import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { Button } from "@superset/ui/button";
import { PageVersionBanner } from "@superset/ui/page-comments";
import { Spinner } from "@superset/ui/spinner";
import { cn } from "@superset/ui/utils";
import {
	type CSSProperties,
	type ReactNode,
	type RefObject,
	useRef,
} from "react";

export interface FleetPageViewProps {
	phase: "loading" | "ready" | "missing" | "failed" | "off";
	isBusy: boolean;
	/** The older version the pane is held at. */
	oldRevision: number | null;
	isQueued: boolean;
	canShowNewest: boolean;
	/** How far to trust this Mac's copy: a time in ms is when it was confirmed. */
	copy: "fresh" | "never" | "unchecked" | number;
	now: number;
	onShowNewest: () => void;
	onRetry: () => void;
	onCheck: () => void;
	rootRef?: RefObject<HTMLDivElement | null>;
	/** The page's frame. */
	children?: ReactNode;
	/** Below the page's frame, where no page can draw. */
	footer?: ReactNode;
}

const bar =
	"flex h-9 shrink-0 items-center justify-center gap-3 border-b bg-muted/40 px-3 text-xs";

export function FleetPageView({
	phase,
	isBusy,
	oldRevision,
	isQueued,
	canShowNewest,
	copy,
	now,
	onShowNewest,
	onRetry,
	onCheck,
	rootRef,
	children,
	footer,
}: FleetPageViewProps) {
	const { formatRelativeTime } = useFormat();
	const ownRef = useRef<HTMLDivElement>(null);
	const root = rootRef ?? ownRef;
	// The button goes away with its message, and focus would fall to the window.
	const keepFocus = (action: () => void) => () => {
		root.current?.focus();
		action();
	};
	const hasBanner = oldRevision !== null || isQueued || copy !== "fresh";
	const startsLower = phase !== "ready" || hasBanner;
	const ago = typeof copy === "number" ? formatRelativeTime(copy, now) : "";

	return (
		<div
			ref={root}
			tabIndex={-1}
			className={cn(
				"flex size-full min-h-0 flex-col outline-none",
				startsLower && "pt-[var(--pane-top-inset,0px)]",
			)}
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
							{canShowNewest && (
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
					<div
						className="relative min-h-0 flex-1 overflow-hidden"
						style={
							startsLower
								? ({ "--pane-top-inset": "0px" } as CSSProperties)
								: undefined
						}
					>
						{children}
					</div>
					{footer}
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
