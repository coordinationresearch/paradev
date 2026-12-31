import { DashboardSidebarWorkspaceItem } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspaceItem";
import type { CleanShownRows } from "../../../../utils/cleanRows";
import { useOpenedFoldersStore } from "../../../../utils/openedFolders";
import type { FolderStage } from "../../../../utils/orderSidebar";
import { ShownStageProvider } from "../../../../utils/shownStageContext";
import { FleetShowMoreButton } from "../../../FleetShowMoreButton";

/** One stage's rows on screen in a project, then "Show N more" where it ends a list. */
export function FleetCleanRows({
	rows,
	more,
	stageOf,
	onWorkspaceHover,
}: Pick<CleanShownRows, "rows" | "more"> & {
	/** Each row's stage, since no folder over it says so. */
	stageOf: ReadonlyMap<string, FolderStage>;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const toggleOpened = useOpenedFoldersStore((state) => state.toggle);
	return (
		<>
			{rows.map((workspace) => (
				<ShownStageProvider
					key={workspace.id}
					value={stageOf.get(workspace.id) ?? null}
				>
					<DashboardSidebarWorkspaceItem
						workspace={workspace}
						isInSection={false}
						indentation="workspace"
						onHoverCardOpen={onWorkspaceHover}
					/>
				</ShownStageProvider>
			))}
			{more && (
				<FleetShowMoreButton
					label={more.label}
					onClick={() => toggleOpened(more.id)}
				/>
			)}
		</>
	);
}
