import type {
	DashboardSidebarHiddenProject,
	DashboardSidebarProject,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { orderProjectsByGroup } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/orderProjectsByGroup";
import type { AppCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider/collections";

/**
 * The two tiers under Projects: Inactive, in sight and
 * easy to start from, and Hidden, folded at the bottom.
 *
 * Inactive is a section id stored on the project's row like any section's.
 * The official app knows no such section, so it lists those projects under
 * Projects. Hidden is upstream's `isHidden`; its id here only names the drop
 * target and is never stored.
 */
export const FLEET_INACTIVE = "fleet-inactive";
export const FLEET_HIDDEN = "fleet-hidden";

type ProjectRows = Pick<AppCollections, "sidebarProjects">;

/** Upstream's section order, with the Inactive projects last. */
export function orderProjectsByTier(
	projects: DashboardSidebarProject[],
	groups: readonly { id: string }[],
): DashboardSidebarProject[] {
	const inactive = projects.filter(
		(project) => project.groupId === FLEET_INACTIVE,
	);
	if (inactive.length === 0) return orderProjectsByGroup(projects, groups);
	const rest = projects.filter((project) => project.groupId !== FLEET_INACTIVE);
	return [...orderProjectsByGroup(rest, groups), ...inactive];
}

/** Hidden projects as rows a drag can pick up, by name. */
export function hiddenTierProjects(
	hidden: readonly DashboardSidebarHiddenProject[],
): DashboardSidebarProject[] {
	return hidden
		.map((project) => ({
			...project,
			githubOwner: null,
			githubRepoName: null,
			createdAt: new Date(0),
			updatedAt: new Date(0),
			isCollapsed: true,
			groupId: FLEET_HIDDEN,
			children: [],
		}))
		.sort((left, right) => left.name.localeCompare(right.name));
}

/**
 * The order a drop saves. Hidden projects stay out of it, so each keeps the
 * place it had and returns there.
 */
export function tierDropOrder(
	order: readonly string[],
	hiddenIds: ReadonlySet<string>,
	moved: { projectId: string; groupId: string | null },
): string[] {
	return order.filter((id) =>
		id === moved.projectId
			? moved.groupId !== FLEET_HIDDEN
			: !hiddenIds.has(id),
	);
}

/**
 * Puts a project in a tier or a section (null is Projects). Hiding keeps its
 * section, and a project folds as it enters Inactive.
 */
export function moveProjectToTier(
	collections: ProjectRows,
	projectId: string,
	groupId: string | null,
): void {
	const row = collections.sidebarProjects.get(projectId);
	if (!row) return;
	if (groupId === FLEET_HIDDEN) {
		if (row.isHidden) return;
		collections.sidebarProjects.update(projectId, (draft) => {
			draft.isHidden = true;
		});
		return;
	}
	if (!row.isHidden && row.groupId === groupId) return;
	collections.sidebarProjects.update(projectId, (draft) => {
		draft.isHidden = false;
		draft.groupId = groupId;
		if (groupId === FLEET_INACTIVE) draft.isCollapsed = true;
	});
}

/** A new workspace makes its project active again. */
export function leaveInactive(
	collections: ProjectRows,
	projectId: string | null,
): void {
	if (projectId === null) return;
	const row = collections.sidebarProjects.get(projectId);
	if (row?.groupId !== FLEET_INACTIVE) return;
	collections.sidebarProjects.update(projectId, (draft) => {
		draft.groupId = null;
	});
}
