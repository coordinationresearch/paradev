import { DashboardSidebarWorkspaceItem } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspaceItem";
import type { DashboardSidebarWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { limitRows, showMoreLabel } from "../../../../utils/cleanRows";
import { useOpenedFoldersStore } from "../../../../utils/openedFolders";
import { useOpenIdIn } from "../../../../utils/openMark";
import type { FolderStage } from "../../../../utils/orderSidebar";
import { ShownStageProvider } from "../../../../utils/shownStageContext";
import { FleetShowMoreButton } from "../../../FleetShowMoreButton";

/** The first rows of a project or of one of its folders, then "Show N more". */
export function FleetCleanRows({
	id,
	rows,
	stageOf,
	onWorkspaceHover,
}: {
	/** Its key among the folders opened with "Show N more". */
	id: string;
	rows: readonly DashboardSidebarWorkspace[];
	/** Each row's stage, where no folder over it says so. */
	stageOf?: ReadonlyMap<string, FolderStage>;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const isOpened = useOpenedFoldersStore((state) => state.ids.includes(id));
	const toggleOpened = useOpenedFoldersStore((state) => state.toggle);
	const openId = useOpenIdIn(rows) ?? null;
	const shown = limitRows(rows, isOpened, openId);
	const more = showMoreLabel(rows.length, shown.length);
	return (
		<>
			{shown.map((workspace) => (
				<ShownStageProvider
					key={workspace.id}
					value={stageOf?.get(workspace.id) ?? null}
				>
					<DashboardSidebarWorkspaceItem
						workspace={workspace}
						isInSection={!stageOf}
						indentation={stageOf ? "workspace" : "grouped"}
						onHoverCardOpen={onWorkspaceHover}
					/>
				</ShownStageProvider>
			))}
			{more && (
				<FleetShowMoreButton label={more} onClick={() => toggleOpened(id)} />
			)}
		</>
	);
}
