import { Trans } from "@lingui/react/macro";
import {
	ContextMenu,
	ContextMenuCheckboxItem,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuSeparator,
	ContextMenuSub,
	ContextMenuSubContent,
	ContextMenuSubTrigger,
	ContextMenuTrigger,
} from "@superset/ui/context-menu";
import {
	LuEye,
	LuEyeOff,
	LuFolderInput,
	LuFolderOpen,
	LuFolderPlus,
	LuList,
	LuPencil,
	LuPlus,
	LuSettings,
	LuTrash2,
	LuX,
} from "react-icons/lu";
import { useUserPreferences } from "renderer/hooks/useUserPreferences";
import { FleetTierMenuItems } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetTierMenuItems";
import { useAfterMenu } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useAfterMenu";
import { FLEET_HIDDEN } from "renderer/routes/_authenticated/_dashboard/fleet/utils/projectTiers";
import { useDashboardSidebarProjectGroups } from "../../../../providers/DashboardSidebarProjectGroupsProvider";
import type { DashboardSidebarProject } from "../../../../types";

interface DashboardSidebarProjectContextMenuProps {
	projectId: string;
	/** A `cloud-repo` stand-in has no checkout, settings or name of its own. */
	kind?: DashboardSidebarProject["kind"];
	groupId: string | null;
	onNewWorkspace: () => void; // Fleet
	onCreateSection: () => void;
	onImportWorktrees: () => void;
	onOpenInFinder: () => void;
	onOpenSettings: () => void;
	onHide: () => void;
	/** Null when the user cannot delete (not an organization owner). */
	onDelete: (() => void) | null;
	onRename: () => void;
	children: React.ReactNode;
}

export function DashboardSidebarProjectContextMenu({
	projectId,
	kind,
	groupId,
	onNewWorkspace,
	onCreateSection,
	onImportWorktrees,
	onOpenInFinder,
	onOpenSettings,
	onHide,
	onDelete,
	onRename,
	children,
}: DashboardSidebarProjectContextMenuProps) {
	const { preferences, setTagFolderHidden } = useUserPreferences();
	const hiddenTags = preferences.hiddenTagFolders[projectId] ?? [];
	const hasCheckout = kind !== "cloud-repo";
	const { groups, canCreateGroup, requestCreateGroup, setProjectGroup } =
		useDashboardSidebarProjectGroups();
	const currentGroup = groups.find((group) => group.id === groupId) ?? null;
	const currentGroupName = currentGroup?.name;
	const newWorkspace = useAfterMenu(onNewWorkspace); // Fleet
	return (
		<ContextMenu>
			<ContextMenuTrigger
				asChild
				// Fleet: a right press leaves the keyboard where the user was typing.
				onMouseDown={(event) => event.button === 2 && event.preventDefault()}
			>
				{children}
			</ContextMenuTrigger>
			<ContextMenuContent
				onCloseAutoFocus={(event) => {
					if (!newWorkspace.onCloseAutoFocus()) event.preventDefault();
				}}
			>
				{/* Fleet: a right click starts a session in the project. */}
				<ContextMenuItem onSelect={newWorkspace.onSelect}>
					<LuPlus className="size-4 mr-2" />
					<Trans>New workspace</Trans>
				</ContextMenuItem>
				<ContextMenuSeparator />
				{hasCheckout && (
					<>
						<ContextMenuItem onSelect={onRename}>
							<LuPencil className="size-4 mr-2" />
							<Trans>Rename</Trans>
						</ContextMenuItem>
						<ContextMenuSeparator />
						<ContextMenuItem onSelect={onOpenInFinder}>
							<LuFolderOpen className="size-4 mr-2" />
							<Trans>Open in Finder</Trans>
						</ContextMenuItem>
						<ContextMenuItem onSelect={onOpenSettings}>
							<LuSettings className="size-4 mr-2" />
							<Trans>Project Settings</Trans>
						</ContextMenuItem>
						<ContextMenuItem onSelect={onCreateSection}>
							<LuFolderPlus className="size-4 mr-2" />
							<Trans>New group</Trans>
						</ContextMenuItem>
						{hiddenTags.length > 0 ? (
							<ContextMenuSub>
								<ContextMenuSubTrigger>
									<LuEye className="size-4 mr-2" />
									<Trans>Hidden folders</Trans>
								</ContextMenuSubTrigger>
								<ContextMenuSubContent className="w-48 max-h-80 overflow-y-auto">
									{hiddenTags.map((tag) => (
										<ContextMenuItem
											key={tag}
											onSelect={() => setTagFolderHidden(projectId, tag, false)}
										>
											{tag}
										</ContextMenuItem>
									))}
								</ContextMenuSubContent>
							</ContextMenuSub>
						) : null}
						<ContextMenuItem onSelect={onImportWorktrees}>
							<LuFolderInput className="size-4 mr-2" />
							<Trans>Import untracked worktrees</Trans>
						</ContextMenuItem>
						<ContextMenuSeparator />
					</>
				)}
				<ContextMenuSub>
					<ContextMenuSubTrigger disabled={groupId === FLEET_HIDDEN}>
						<LuList className="size-4 mr-2" />
						<Trans>Section</Trans>
					</ContextMenuSubTrigger>
					<ContextMenuSubContent className="w-48 max-h-80 overflow-y-auto">
						{groups.map((group) => (
							<ContextMenuCheckboxItem
								key={group.id}
								checked={group.id === currentGroup?.id}
								onSelect={() => setProjectGroup(projectId, group.id)}
							>
								{group.name}
							</ContextMenuCheckboxItem>
						))}
						{currentGroup ? (
							<ContextMenuItem
								onSelect={() => setProjectGroup(projectId, null)}
							>
								<LuX className="size-4" />
								<Trans>Remove from {currentGroupName}</Trans>
							</ContextMenuItem>
						) : null}
						{groups.length > 0 ? <ContextMenuSeparator /> : null}
						<ContextMenuItem
							disabled={!canCreateGroup}
							onSelect={() => requestCreateGroup(projectId)}
						>
							<LuPlus className="size-4" />
							<Trans>New section…</Trans>
						</ContextMenuItem>
					</ContextMenuSubContent>
				</ContextMenuSub>
				<ContextMenuSeparator />
				<FleetTierMenuItems projectId={projectId} groupId={groupId} />
				{groupId !== FLEET_HIDDEN && (
					<ContextMenuItem onSelect={onHide}>
						<LuEyeOff className="size-4 mr-2" />
						<Trans>Hide from Sidebar</Trans>
					</ContextMenuItem>
				)}
				{onDelete ? (
					<ContextMenuItem variant="destructive" onSelect={onDelete}>
						<LuTrash2 className="size-4 mr-2" />
						<Trans>Delete Project…</Trans>
					</ContextMenuItem>
				) : null}
			</ContextMenuContent>
		</ContextMenu>
	);
}
