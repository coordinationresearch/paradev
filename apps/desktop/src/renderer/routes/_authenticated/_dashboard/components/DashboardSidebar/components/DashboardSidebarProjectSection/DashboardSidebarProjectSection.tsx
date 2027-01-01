import type {
	DraggableAttributes,
	DraggableSyntheticListeners,
} from "@dnd-kit/core";
import { useMemo } from "react";
import { LuEye } from "react-icons/lu";
import { FleetProjectNumber } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetProjectNumber";
import { FleetProjectSection } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetProjectSection";
import { FleetProjectStats } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetProjectStats";
import { useHeaderOpenMark } from "renderer/routes/_authenticated/_dashboard/fleet/utils/openMark";
import { FLEET_HIDDEN } from "renderer/routes/_authenticated/_dashboard/fleet/utils/projectTiers";
import { fleetProjectRowClass } from "renderer/routes/_authenticated/_dashboard/fleet/utils/sidebarLayout";
import { DeleteProjectDialog } from "renderer/routes/_authenticated/components/DeleteProjectDialog";
import { useHidesActiveWorkspace } from "../../hooks/useHidesActiveWorkspace";
import type { DashboardSidebarProject } from "../../types";
import { getProjectChildrenWorkspaces } from "../../utils/projectChildren";
import { DashboardSidebarCollapsible } from "../DashboardSidebarCollapsible";
import { DashboardSidebarCollapsedProjectContent } from "./components/DashboardSidebarCollapsedProjectContent";
import { DashboardSidebarExpandedProjectContent } from "./components/DashboardSidebarExpandedProjectContent";
import { DashboardSidebarProjectContextMenu } from "./components/DashboardSidebarProjectContextMenu";
import { DashboardSidebarProjectRow } from "./components/DashboardSidebarProjectRow";
import { ImportWorktreesDialog } from "./components/ImportWorktreesDialog";
import { useDashboardSidebarProjectSectionActions } from "./hooks/useDashboardSidebarProjectSectionActions";

interface DashboardSidebarProjectSectionProps {
	project: DashboardSidebarProject;
	isSidebarCollapsed?: boolean;
	/** A project is dragged: this one's rows are out of the way, still mounted. */
	isDraggingProject?: boolean;
	/** The copy under the pointer, which is only the header. */
	isDragOverlay?: boolean;
	workspaceShortcutLabels: Map<string, string>;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
	onToggleCollapse: (projectId: string) => void;
	dragHandleListeners?: DraggableSyntheticListeners;
	dragHandleAttributes?: DraggableAttributes;
}

export function DashboardSidebarProjectSection({
	project,
	isSidebarCollapsed = false,
	isDraggingProject = false,
	isDragOverlay = false,
	workspaceShortcutLabels,
	onWorkspaceHover,
	onToggleCollapse,
	dragHandleListeners,
	dragHandleAttributes,
}: DashboardSidebarProjectSectionProps) {
	const flattenedCollapsedWorkspaces = useMemo(
		() => getProjectChildrenWorkspaces(project.children),
		[project.children],
	);

	const hidesActiveWorkspace = useHidesActiveWorkspace(
		project.isCollapsed,
		flattenedCollapsedWorkspaces,
	);
	const openMark = useHeaderOpenMark(
		project.isCollapsed,
		flattenedCollapsedWorkspaces,
	);

	const {
		canDeleteProject,
		cancelRename,
		confirmImportWorktrees,
		deleteSection,
		handleImportWorktrees,
		handleNewSection,
		hideProject,
		isDeleteDialogOpen,
		leaveProjectIfActive,
		openDeleteDialog,
		projectHostIds,
		setIsDeleteDialogOpen,
		handleNewWorkspace,
		handleOpenInFinder,
		handleOpenSettings,
		importableWorktrees,
		isImportingWorktrees,
		isRenaming,
		renameSection,
		renameValue,
		setImportableWorktrees,
		setRenameValue,
		startRename,
		submitRename,
		toggleSectionCollapsed,
	} = useDashboardSidebarProjectSectionActions({
		project,
	});

	const isCloudRepo = project.kind === "cloud-repo";
	const totalWorkspaceCount = flattenedCollapsedWorkspaces.length;

	const deleteProjectDialog = canDeleteProject && (
		<DeleteProjectDialog
			open={isDeleteDialogOpen}
			onOpenChange={setIsDeleteDialogOpen}
			projectId={project.id}
			projectName={project.name}
			hostIds={projectHostIds}
			onDeleted={leaveProjectIfActive}
			onHide={hideProject}
		/>
	);

	// Rendered only while open so the checkbox state resets per invocation.
	const importWorktreesDialog = importableWorktrees && (
		<ImportWorktreesDialog
			open
			worktrees={importableWorktrees}
			isImporting={isImportingWorktrees}
			onOpenChange={(open) => {
				if (!open) setImportableWorktrees(null);
			}}
			onConfirm={confirmImportWorktrees}
		/>
	);

	if (isSidebarCollapsed) {
		return (
			<DashboardSidebarProjectContextMenu
				projectId={project.id}
				kind={project.kind}
				groupId={project.groupId}
				onNewWorkspace={handleNewWorkspace}
				onCreateSection={handleNewSection}
				onImportWorktrees={handleImportWorktrees}
				onOpenInFinder={handleOpenInFinder}
				onOpenSettings={handleOpenSettings}
				onHide={hideProject}
				onDelete={canDeleteProject ? openDeleteDialog : null}
				onRename={startRename}
			>
				<div className="mt-1 first:mt-0">
					<DashboardSidebarCollapsedProjectContent
						projectId={project.id}
						projectName={project.name}
						iconUrl={project.iconUrl}
						projectColor={project.color}
						isCollapsed={project.isCollapsed}
						isActive={hidesActiveWorkspace}
						totalWorkspaceCount={totalWorkspaceCount}
						workspaceShortcutLabels={workspaceShortcutLabels}
						onWorkspaceHover={onWorkspaceHover}
						onToggleCollapse={() => onToggleCollapse(project.id)}
					/>
					{importWorktreesDialog}
					{deleteProjectDialog}
				</div>
			</DashboardSidebarProjectContextMenu>
		);
	}

	return (
		<FleetProjectSection project={project}>
			<DashboardSidebarProjectContextMenu
				projectId={project.id}
				kind={project.kind}
				groupId={project.groupId}
				onNewWorkspace={handleNewWorkspace}
				onCreateSection={handleNewSection}
				onImportWorktrees={handleImportWorktrees}
				onOpenInFinder={handleOpenInFinder}
				onOpenSettings={handleOpenSettings}
				onHide={hideProject}
				onDelete={canDeleteProject ? openDeleteDialog : null}
				onRename={startRename}
			>
				<DashboardSidebarProjectRow
					projectName={project.name}
					iconUrl={project.iconUrl}
					projectColor={project.color}
					isCollapsed={project.isCollapsed}
					isActive={openMark !== undefined}
					data-fleet-open={openMark}
					isRenaming={isRenaming}
					renameValue={renameValue}
					onRenameValueChange={setRenameValue}
					onSubmitRename={submitRename}
					onCancelRename={cancelRename}
					onStartRename={isCloudRepo ? undefined : startRename}
					onToggleCollapse={() => onToggleCollapse(project.id)}
					onNewWorkspace={handleNewWorkspace}
					className={fleetProjectRowClass(
						project.groupId,
						openMark !== undefined,
					)}
					fleetHoverIcon={
						project.groupId === FLEET_HIDDEN ? (
							<LuEye className="hidden size-4 text-muted-foreground group-hover:block" />
						) : undefined
					}
					fleetNumber={<FleetProjectNumber id={project.id} />}
					fleetStats={
						<FleetProjectStats
							project={project}
							onOpenProject={onToggleCollapse}
							onOpenFolder={toggleSectionCollapsed}
						/>
					}
					{...(dragHandleAttributes ?? {})}
					{...(dragHandleListeners ?? {})}
				/>
			</DashboardSidebarProjectContextMenu>

			<div hidden={isDraggingProject}>
				<DashboardSidebarCollapsible
					isCollapsed={isDragOverlay || project.isCollapsed}
				>
					<DashboardSidebarExpandedProjectContent
						containerId={project.id}
						projectId={project.id}
						workspaceShortcutLabels={workspaceShortcutLabels}
						onWorkspaceHover={onWorkspaceHover}
						onDeleteSection={deleteSection}
						onRenameSection={renameSection}
						onToggleSectionCollapse={toggleSectionCollapsed}
					/>
				</DashboardSidebarCollapsible>
			</div>
			{importWorktreesDialog}
			{deleteProjectDialog}
		</FleetProjectSection>
	);
}
