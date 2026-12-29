import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";

/** A project workspace as the sidebar shows it. */
export interface ShownRow {
	id: string;
	projectId: string;
	/** The folder it sits in (Done, Review), or null for a row in none. */
	folderId: string | null;
	/** Not on screen: in a collapsed project or folder, or behind "Show N more". */
	folded: boolean;
}

/**
 * Every project workspace in the order the sidebar shows it, folded rows
 * included. `onScreen` is the rows it has on screen, so one in a folded
 * section or behind "Show N more" is folded too.
 */
export function fleetShownRows(
	projects: readonly DashboardSidebarProject[],
	onScreen: ReadonlySet<string>,
): ShownRow[] {
	return projects.flatMap((project) =>
		project.children.flatMap((child): ShownRow[] =>
			child.type === "workspace"
				? [
						{
							id: child.workspace.id,
							projectId: project.id,
							folderId: null,
							folded: !onScreen.has(child.workspace.id),
						},
					]
				: child.section.workspaces.map((workspace) => ({
						id: workspace.id,
						projectId: project.id,
						folderId: child.section.id,
						folded: !onScreen.has(workspace.id),
					})),
		),
	);
}

/**
 * The row to open after `removedId` closes. It stays in the folder first:
 * the nearest open row above it there, else below. Once the folder
 * has none, it's the nearest open row above in the project, else below, into
 * the next project if need be, else above in an earlier project.
 * Rows in no folder can sit anywhere among the folders, so they
 * start at the project. A row in a collapsed project or folder is never
 * picked. Null when the removed row isn't shown or no open row is left.
 */
export function pickAfterClose(
	rows: readonly ShownRow[],
	removedId: string,
	canOpen: (id: string) => boolean,
): string | null {
	const at = rows.findIndex((row) => row.id === removedId);
	const removed = rows[at];
	if (!removed) return null;
	const isOpen = (row: ShownRow) =>
		row.id !== removedId && !row.folded && canOpen(row.id);
	const above = rows.slice(0, at).reverse().filter(isOpen);
	const below = rows.slice(at + 1).filter(isOpen);
	const inProject = (row: ShownRow) => row.projectId === removed.projectId;
	const inFolder = (row: ShownRow) =>
		removed.folderId !== null &&
		inProject(row) &&
		row.folderId === removed.folderId;
	const picked =
		above.find(inFolder) ??
		below.find(inFolder) ??
		above.find(inProject) ??
		below[0] ??
		above[0];
	return picked?.id ?? null;
}

/**
 * The same for a row the user closes in Priority, Recent or Queue, whose copies on
 * screen are `rows`: the nearest above it there, else below. `index` is where
 * the row was, for one that has left the section already. Null once the
 * section has no other row to open.
 */
export function pickCopyAfterClose(
	rows: readonly string[],
	removedId: string,
	index: number,
	canOpen: (id: string) => boolean,
): string | null {
	const at = rows.indexOf(removedId);
	const gap = at === -1 ? index : at;
	if (gap < 0) return null;
	const isOpen = (id: string) => id !== removedId && canOpen(id);
	return (
		rows.slice(0, gap).reverse().find(isOpen) ??
		rows.slice(gap).find(isOpen) ??
		null
	);
}
