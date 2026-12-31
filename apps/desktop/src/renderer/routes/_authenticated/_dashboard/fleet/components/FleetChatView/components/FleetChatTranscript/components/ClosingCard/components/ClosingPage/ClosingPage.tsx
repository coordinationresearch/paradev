import { useOpenFromGrid } from "../../../../../../../../hooks/useOpenFromGrid";
import { usePagePictures } from "../../../../../../../../hooks/usePagePictures";
import { keyOf } from "../../../../../../../../utils/tileViews";
import { useSessionPagesHere } from "../../../../providers/SessionPagesProvider";
import { StageCardPage } from "../../../StageCard/components/StageCardPage";
import { useClosingPage } from "./hooks/useClosingPage";

export function ClosingPage({
	line,
	startedAt,
	repliedAt,
}: {
	line: string;
	startedAt: number;
	repliedAt: number;
}) {
	const { workspaceId } = useSessionPagesHere();
	const page = useClosingPage(line, startedAt, repliedAt);
	const pictures = usePagePictures(workspaceId, page);
	const openPage = useOpenFromGrid();
	if (!page) return null;
	return (
		<StageCardPage
			title={page.title}
			picture={pictures.at(-1)?.src}
			onOpen={() => openPage(workspaceId, null, keyOf(page.source))}
		/>
	);
}
