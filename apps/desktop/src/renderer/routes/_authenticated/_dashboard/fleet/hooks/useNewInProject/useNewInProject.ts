import { CLOUD_HOST_ID } from "@superset/shared/host-routing";
import {
	useOpenNewSession,
	useOpenNewWorkspace,
	useOpenNewWorkspaceForHost,
} from "renderer/hooks/useOpenNewWorkspace";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { CLEAN_SESSIONS_ID } from "../../utils/cleanRows";

/** What a project's "+" in By project is called, and what it opens: the launcher with that project picked. */
export function useNewInProject({
	id,
	kind,
}: Pick<DashboardSidebarProject, "id" | "kind">): {
	label: string;
	open: () => void;
} {
	const openNewWorkspace = useOpenNewWorkspace();
	const openNewWorkspaceForHost = useOpenNewWorkspaceForHost();
	const openNewSession = useOpenNewSession();
	if (id === CLEAN_SESSIONS_ID)
		return { label: "New session", open: openNewSession };
	return {
		label: "New workspace",
		open: () =>
			kind === "cloud-repo"
				? openNewWorkspaceForHost(CLOUD_HOST_ID, id)
				: openNewWorkspace(id),
	};
}
