import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import { useEffect, useState } from "react";
import { useHotkeyDisplay } from "renderer/hotkeys";
import type { FleetPageChange } from "shared/types/fleet-pages";
import { type PageChoicesState, SETTLE_MS } from "../../utils/pageChoices";
import { asPlainText } from "./utils/asPlainText";

export interface FleetPageChoicesProps extends PageChoicesState {
	onSend: (changes: FleetPageChange[]) => void;
	/** How long the list has to stay the same before it can be sent. */
	settleMs?: number;
}

/** What the page has saved since the user's last Send, and the only way to send it. */
export function FleetPageChoices({
	changes,
	isWaiting,
	unsent,
	isSending,
	outcome,
	error,
	onSend,
	settleMs = SETTLE_MS,
}: FleetPageChoicesProps) {
	const keys = useHotkeyDisplay("FLEET_SEND_PAGE");
	const list = JSON.stringify(changes);
	const [settled, setSettled] = useState<string | null>(null);
	// A page can change a value as the user presses, so each new list starts with the
	// button off in the same draw.
	const isSettled = settled === list;

	useEffect(() => {
		const timer = setTimeout(() => setSettled(list), settleMs);
		return () => clearTimeout(timer);
	}, [list, settleMs]);

	const hasChanges = changes.length > 0;
	if (!hasChanges && !outcome && !error) return null;

	return (
		<div className="flex max-h-1/2 shrink-0 flex-col border-t bg-muted/40 px-3 py-1 text-xs">
			{hasChanges && (
				<dl className="min-h-0 overflow-y-auto py-1">
					{changes.map(({ key, json }) => (
						<div key={key} className="flex min-w-0 gap-2 leading-5">
							<dt className="max-w-1/2 shrink-0 truncate text-muted-foreground">
								<bdi>{asPlainText(key)}</bdi>
							</dt>
							<dd className="min-w-0 truncate">
								{json === null ? (
									<span className="text-muted-foreground italic">
										<Trans context="saved value">Removed</Trans>
									</span>
								) : (
									<bdi>{asPlainText(json)}</bdi>
								)}
							</dd>
						</div>
					))}
				</dl>
			)}
			<div className="flex min-h-7 shrink-0 items-center gap-3">
				<output
					className={cn(
						"min-w-0 flex-1",
						error ? "text-destructive" : "text-muted-foreground",
					)}
				>
					{error === "send" ? (
						<Trans>This couldn't be sent. Try again.</Trans>
					) : error === "quota_exceeded" ? (
						<Trans>This page has no room left to save your last change</Trans>
					) : error === "rate_limited" ? (
						<Trans>
							This page saved too often, so your last change wasn't saved
						</Trans>
					) : error === "revoked" ? (
						<Trans>This page can't save here any more. Open it again.</Trans>
					) : error ? (
						<Trans>Your last change on this page wasn't saved</Trans>
					) : unsent > 0 ? (
						<Trans>Saved on this Mac, not sent yet</Trans>
					) : outcome === "sent" ? (
						<Trans>Sent to the session</Trans>
					) : outcome === "saved" ? (
						<Trans>Saved for the session</Trans>
					) : null}
				</output>
				{hasChanges && (
					<Button
						size="xs"
						disabled={!isSettled || isSending}
						// Focused, it would take a key the user meant for the page.
						onMouseDown={(event) => event.preventDefault()}
						onClick={(event) => {
							event.currentTarget.blur();
							onSend(changes);
						}}
					>
						{isWaiting ? (
							<Trans>Send to session</Trans>
						) : (
							<Trans>Save for the session</Trans>
						)}
						{keys.text !== "Unassigned" && (
							<kbd aria-hidden className="font-sans opacity-70">
								{keys.text}
							</kbd>
						)}
					</Button>
				)}
			</div>
		</div>
	);
}
