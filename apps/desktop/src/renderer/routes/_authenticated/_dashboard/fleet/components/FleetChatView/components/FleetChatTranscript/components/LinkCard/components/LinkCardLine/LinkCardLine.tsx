import { Trans } from "@lingui/react/macro";
import type { LinkCardLine as Line } from "../../../../../../../../utils/sessionLinks";

/** One thing said, after who said it. */
export function LinkCardLine({
	line: { kind, text },
	isOnlySent,
}: {
	line: Line;
	/** The card's title already says this session wrote it. */
	isOnlySent: boolean;
}) {
	const words = text ? `“${text}”` : null;
	return (
		<p className="line-clamp-4 break-words">
			{!isOnlySent && (
				<span className="font-medium text-muted-foreground">
					{kind === "owner" ? (
						<Trans>You said there</Trans>
					) : kind === "in" ? (
						<Trans>It wrote</Trans>
					) : (
						<Trans>This session wrote</Trans>
					)}{" "}
				</span>
			)}
			{words}
		</p>
	);
}
