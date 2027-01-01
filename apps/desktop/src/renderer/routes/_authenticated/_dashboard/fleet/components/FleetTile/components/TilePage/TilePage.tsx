import { useState } from "react";
import { PageViewer } from "renderer/routes/_authenticated/_dashboard/components/PageViewer";
import { FleetPagePane } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/FleetPagePane";
import type { FleetPagePaneData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { PageSource } from "../../../../utils/tileViews";

/** A page in a tile. Mount it with the page's key: it shows one page. */
export function TilePage({
	workspaceId,
	source,
	title,
	onEngage,
}: {
	workspaceId: string;
	source: PageSource;
	title: string;
	/** The user clicked into the page, which its frame keeps from the tile. */
	onEngage: () => void;
}) {
	const [data, setData] = useState<FleetPagePaneData>({
		page: source.kind === "private" ? source.page : "",
	});
	const [commentsEnabled, setCommentsEnabled] = useState(false);

	if (source.kind === "private") {
		return (
			<FleetPagePane
				workspaceId={workspaceId}
				paneId={`fleet-grid:${workspaceId}`}
				data={data}
				onDataChange={setData}
				onFocus={onEngage}
			/>
		);
	}
	return (
		<PageViewer
			slug={source.slug}
			pageId={source.pageId}
			title={title}
			commentsEnabled={commentsEnabled}
			onFramePointerDown={onEngage}
			onCommentsEnabledChange={setCommentsEnabled}
		/>
	);
}
