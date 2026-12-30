import { Trans } from "@lingui/react/macro";
import {
	DropdownMenuItem,
	DropdownMenuSeparator,
} from "@superset/ui/dropdown-menu";
import {
	Bot,
	Check,
	FileText,
	RotateCw,
	Share2,
	SquareMousePointer,
} from "lucide-react";
import { usePageHeaderData } from "renderer/routes/_authenticated/_dashboard/hooks/usePageHeaderData";
import { usePagePaneUi } from "../../../../../../hooks/usePaneRegistry/hooks/usePagePaneUi";
import type { OpenCloudPage } from "../../utils/cloudPageOf";

interface CloudPageItemsProps {
	page: OpenCloudPage;
	runAfterClose: (action: () => void) => void;
}

/** What Paradev has as unnamed icons over a shared page. */
export function CloudPageItems({ page, runAfterClose }: CloudPageItemsProps) {
	const { data, uiId } = page;
	const { canComment, threads, onRefresh } = usePageHeaderData(data);
	const {
		commentsEnabled,
		setCommentsEnabled,
		setShareOpen,
		setMenuOpen,
		setAgentsOpen,
	} = usePagePaneUi(uiId);
	const openCount = threads.filter((thread) => !thread.resolved).length;

	return (
		<>
			{canComment && (
				<DropdownMenuItem
					role="menuitemcheckbox"
					aria-checked={commentsEnabled}
					onSelect={() => setCommentsEnabled(!commentsEnabled)}
				>
					<SquareMousePointer className="size-4" />
					<Trans>Comment</Trans>
					<span className="ml-auto flex items-center gap-1.5 text-muted-foreground tabular-nums">
						{openCount > 0 && openCount}
						{commentsEnabled && <Check className="size-4 text-foreground" />}
					</span>
				</DropdownMenuItem>
			)}
			<DropdownMenuItem
				onSelect={() => runAfterClose(() => setAgentsOpen(true))}
			>
				<Bot className="size-4" />
				<Trans>Listening Agents</Trans>
			</DropdownMenuItem>
			<DropdownMenuItem
				onSelect={() => runAfterClose(() => setShareOpen(true))}
			>
				<Share2 className="size-4" />
				<Trans>Share</Trans>
			</DropdownMenuItem>
			<DropdownMenuItem onSelect={() => void onRefresh()}>
				<RotateCw className="size-4" />
				<Trans>Refresh</Trans>
			</DropdownMenuItem>
			<DropdownMenuItem onSelect={() => runAfterClose(() => setMenuOpen(true))}>
				<FileText className="size-4" />
				<Trans>Page Options</Trans>
			</DropdownMenuItem>
			<DropdownMenuSeparator />
		</>
	);
}
