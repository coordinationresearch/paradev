import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { Input } from "@superset/ui/input";
import { ListFilter } from "lucide-react";
import { type MouseEvent, useState } from "react";
import { useNow } from "renderer/hooks/useNow";
import { PageIcon } from "renderer/routes/_authenticated/_dashboard/fleet/components/PageIcon";
import {
	pageIcon,
	pageName,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageIcon";
import { matchingPrivatePages } from "renderer/routes/_authenticated/_dashboard/fleet/utils/privatePageList";
import type { FleetPageSummary } from "shared/types/fleet-pages";

interface PrivatePagesSectionProps {
	pages: FleetPageSummary[];
	failed: boolean;
	onRetry: () => void;
	onOpen: (page: string, event: MouseEvent) => void;
}

/**
 * Fleet: this workspace's private pages. The filter is this component's own
 * state: the search box above it asks the cloud, so the two never share text.
 */
export function PrivatePagesSection({
	pages,
	failed,
	onRetry,
	onOpen,
}: PrivatePagesSectionProps) {
	const { t } = useLingui();
	const [filter, setFilter] = useState("");
	const now = useNow(60_000);
	const { formatCompactRelativeTime } = useFormat();
	const shown = matchingPrivatePages(pages, filter);

	return (
		<section className="ph-no-capture py-1">
			<div className="flex h-7 items-center px-2 font-medium text-[11px] text-muted-foreground">
				<Trans>Private pages</Trans>
			</div>
			{(pages.length > 0 || filter !== "") && (
				<div className="relative px-1 pb-1">
					<ListFilter className="pointer-events-none absolute top-3.5 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
					<Input
						value={filter}
						onChange={(event) => setFilter(event.target.value)}
						placeholder={t({ message: "Filter private pages on this Mac" })}
						aria-label={t({ message: "Filter private pages on this Mac" })}
						autoComplete="off"
						spellCheck={false}
						className="h-7 w-full pl-7 text-xs"
					/>
				</div>
			)}
			{shown.map((page) => (
				<button
					key={page.page}
					type="button"
					onClick={(event) => onOpen(page.page, event)}
					className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs outline-none transition-colors hover:bg-accent/40 focus-visible:ring-1 focus-visible:ring-ring"
				>
					<PageIcon icon={pageIcon(page.title)} />
					<span className="min-w-0 flex-1 truncate font-medium text-foreground">
						{pageName(page.title)}
					</span>
					<span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
						{page.updatedAt === null ? (
							<Trans>Queued</Trans>
						) : (
							formatCompactRelativeTime(new Date(page.updatedAt), now)
						)}
					</span>
				</button>
			))}
			{failed ? (
				<div className="flex items-center justify-between px-2 py-1.5 text-muted-foreground text-xs">
					<Trans>Couldn't load pages</Trans>
					<button
						type="button"
						onClick={onRetry}
						className="hover:text-foreground"
					>
						<Trans>Try again</Trans>
					</button>
				</div>
			) : (
				shown.length === 0 && (
					<div className="px-2 py-1.5 text-muted-foreground/70 text-xs">
						{pages.length > 0 ? (
							<Trans>No matching pages</Trans>
						) : (
							<Trans>No pages yet</Trans>
						)}
					</div>
				)
			)}
		</section>
	);
}
