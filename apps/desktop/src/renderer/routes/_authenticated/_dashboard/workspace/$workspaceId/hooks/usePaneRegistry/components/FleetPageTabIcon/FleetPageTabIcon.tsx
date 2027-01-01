import { useMemo, useSyncExternalStore } from "react";
import { PageIcon } from "renderer/routes/_authenticated/_dashboard/fleet/components/PageIcon";
import { pageIcon } from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageIcon";
import { privatePageTitles } from "renderer/routes/_authenticated/_dashboard/fleet/utils/privatePageTitles";
import { useWorkspace } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceProvider";

/** A private page's icon, which its title brings once the workspace's list has loaded. */
export function FleetPageTabIcon({
	paneId,
	page,
}: {
	paneId: string;
	page: string;
}) {
	const { workspace } = useWorkspace();
	const source = useMemo(
		() => privatePageTitles.whole(workspace.id, paneId, page),
		[workspace.id, paneId, page],
	);
	const title = useSyncExternalStore(source.subscribe, source.getSnapshot);
	return <PageIcon icon={pageIcon(title)} />;
}
