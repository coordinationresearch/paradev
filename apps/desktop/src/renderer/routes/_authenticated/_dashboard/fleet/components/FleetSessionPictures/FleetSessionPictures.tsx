import { useMentionedPage } from "../../hooks/useMentionedPage";
import { usePagePictures } from "../../hooks/usePagePictures";
import { FleetPagePictures } from "../FleetPagePictures";

/** The pictures of the page a session's last line sends the user to. */
export function FleetSessionPictures({
	workspaceId,
	line,
}: {
	workspaceId: string;
	line: string;
}) {
	const page = useMentionedPage(workspaceId, line);
	return <FleetPagePictures pictures={usePagePictures(workspaceId, page)} />;
}
