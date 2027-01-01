import { useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { ChartNoAxesColumn, Heart, MessageCircle, Repeat2 } from "lucide-react";
import type { WebLinkPost } from "../../../../types";

/** A post's counts as X draws them; one X doesn't give, or gives as 0, is its icon alone. */
export function PostCounts({
	stats,
}: {
	stats: NonNullable<WebLinkPost["stats"]>;
}) {
	const { t } = useLingui();
	const { formatCompactNumber } = useFormat();
	const counts = [
		{ Icon: MessageCircle, count: stats.replies, name: t`Replies` },
		{ Icon: Repeat2, count: stats.reposts, name: t`Reposts` },
		{ Icon: Heart, count: stats.likes, name: t`Likes` },
		{ Icon: ChartNoAxesColumn, count: stats.views, name: t`Views` },
	];
	return (
		<span className="flex items-center justify-between pt-0.5 text-muted-foreground text-xs tabular-nums">
			{counts.map(({ Icon, count, name }) => (
				<span className="flex items-center gap-1" key={name}>
					<Icon aria-hidden="true" className="size-3.5" />
					<span className="sr-only">{name}</span>
					{count ? formatCompactNumber(count) : null}
				</span>
			))}
		</span>
	);
}
